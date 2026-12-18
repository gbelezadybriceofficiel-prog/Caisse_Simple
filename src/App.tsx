import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  TrendingUp,
  TrendingDown,
  Wallet,
  Search,
  Trash2,
  Calendar,
  Edit2,
  History,
  FileText,
  AlertCircle,
  ArrowUpRight,
  ArrowDownRight,
  LayoutDashboard,
  PieChart as PieChartIcon,
  Tags,
  User as UserIcon,
  LogOut,
  Home,
  MailCheck,
  RefreshCw,
  Loader2,
  WifiOff,
  CloudUpload,
} from 'lucide-react';
import { onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { format, parseISO, startOfMonth, endOfMonth, isWithinInterval, isValid } from 'date-fns';
import { fr } from 'date-fns/locale';
import {
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from 'recharts';
import { cn, formatCurrency } from './lib/utils';
import {
  buildCategorySummary,
  exportTransactionsCsv,
  exportReportPdf,
} from './lib/export';
import { CATEGORIES, CategoryItem, Transaction, TransactionType } from './types';
import LandingPage from './components/LandingPage';
import AuthPage from './components/AuthPage';
import {
  CategoryManagerModal,
  CategoryTransactionsModal,
  UserProfileModal,
} from './components/CategoryModals';
import { HistoryModal } from './components/HistoryModal';
import { ReportPrintModal } from './components/ReportPrintModal';
import { PWAInstallButton } from './components/PWAInstallButton';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import {
  auth,
  isFirebaseConfigured,
  testFirestoreConnection,
} from './lib/firebase';
import {
  subscribeToTransactions,
  subscribeToCategories,
  syncPendingQueueToFirestore,
  formatFirestoreUserMessage,
} from './lib/firestoreService';
import {
  PendingSyncItem,
  loadPendingQueue,
  savePendingQueue,
  enqueuePendingOperation,
  applyPendingTransactions,
  applyPendingCategories,
} from './lib/syncQueue';
import {
  AppView,
  AuthMode,
  TRANSACTIONS_STORAGE_KEY,
  CATEGORIES_STORAGE_KEY,
  createDefaultCategories,
  createDemoTransactions,
  loadLocalUserName,
  saveLocalUserName,
  isDemoModeActive,
  enterDemoMode,
  resendVerificationEmail,
  reloadFirebaseUser,
  signOutAll,
} from './services/authService';

const STORAGE_KEY = TRANSACTIONS_STORAGE_KEY;
const PIE_COLORS = [
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#6366f1',
  '#14b8a6',
  '#f97316',
  '#ec4899',
  '#84cc16',
  '#06b6d4',
];

interface LoadResult<T> {
  items: T[];
  loaded: boolean;
  error: string | null;
}

function generateLocalId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function getDefaultCategoryForType(
  categories: CategoryItem[],
  type: TransactionType
): string {
  const match = categories.find((c) => c.type === type);
  if (match) return match.name;
  return CATEGORIES[type][0];
}

function createDefaultTransactionForm(
  categories: CategoryItem[],
  type: TransactionType = 'income'
): {
  description: string;
  amount: string;
  type: TransactionType;
  category: string;
  date: string;
} {
  return {
    description: '',
    amount: '',
    type,
    category: getDefaultCategoryForType(categories, type),
    date: format(new Date(), 'yyyy-MM-dd'),
  };
}

function normalizeStoredTransaction(raw: unknown): Transaction | null {
  if (!raw || typeof raw !== 'object') {
    return null;
  }
  const record = raw as Record<string, unknown>;
  const description = typeof record.description === 'string' ? record.description.trim() : '';
  const amount = Number(record.amount);
  const type: TransactionType | null =
    record.type === 'income' || record.type === 'expense' ? record.type : null;
  const date = typeof record.date === 'string' ? record.date.trim() : '';

  if (!description || !Number.isFinite(amount) || amount <= 0 || !type || !date) {
    return null;
  }

  const parsedDate = parseISO(date);
  if (!isValid(parsedDate)) {
    return null;
  }

  const rawCategory = typeof record.category === 'string' ? record.category.trim() : '';
  const category =
    rawCategory.length > 0
      ? rawCategory.slice(0, 80)
      : type === 'income'
        ? 'Autres recettes'
        : 'Autres dépenses';

  const id =
    typeof record.id === 'string' && record.id.trim().length > 0
      ? record.id.trim()
      : generateLocalId('tx');

  return { id, description, amount, type, category, date };
}

function loadStoredTransactionsSafe(): LoadResult<Transaction> {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === null) {
      return { items: [], loaded: true, error: null };
    }
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return {
        items: [],
        loaded: false,
        error:
          'Les transactions locales enregistrées sont invalides et n’ont pas été écrasées.',
      };
    }
    const normalized = parsed
      .map(normalizeStoredTransaction)
      .filter((item): item is Transaction => item !== null);
    return { items: normalized, loaded: true, error: null };
  } catch {
    return {
      items: [],
      loaded: false,
      error:
        'Impossible de lire le stockage local du navigateur. Vos données pourraient ne pas être conservées.',
    };
  }
}

function normalizeStoredCategory(raw: unknown): CategoryItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const name = typeof record.name === 'string' ? record.name.trim().slice(0, 80) : '';
  const type: TransactionType | null =
    record.type === 'income' || record.type === 'expense' ? record.type : null;
  if (!name || !type) return null;
  const id =
    typeof record.id === 'string' && record.id.trim().length > 0
      ? record.id.trim()
      : generateLocalId('cat');
  return { id, name, type };
}

function loadStoredCategoriesSafe(): LoadResult<CategoryItem> {
  try {
    const saved = localStorage.getItem(CATEGORIES_STORAGE_KEY);
    if (saved === null) {
      return { items: createDefaultCategories(), loaded: true, error: null };
    }
    const parsed: unknown = JSON.parse(saved);
    if (!Array.isArray(parsed)) {
      return {
        items: createDefaultCategories(),
        loaded: false,
        error:
          'Les catégories locales enregistrées sont invalides et n’ont pas été écrasées.',
      };
    }
    const normalized = parsed
      .map(normalizeStoredCategory)
      .filter((item): item is CategoryItem => item !== null);
    return {
      items: normalized.length > 0 ? normalized : createDefaultCategories(),
      loaded: true,
      error: null,
    };
  } catch {
    return {
      items: createDefaultCategories(),
      loaded: false,
      error: 'Impossible de lire les catégories depuis le stockage local du navigateur.',
    };
  }
}

function formatDateSafe(dateStr: string, pattern: string, useFrenchLocale = false): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  if (!isValid(parsed)) return dateStr;
  return useFrenchLocale ? format(parsed, pattern, { locale: fr }) : format(parsed, pattern);
}

function isDateInRange(dateStr: string, startStr: string, endStr: string): boolean {
  const date = parseISO(dateStr);
  const start = parseISO(startStr);
  const end = parseISO(endStr);
  if (!isValid(date) || !isValid(start) || !isValid(end) || start > end) {
    return false;
  }
  return isWithinInterval(date, { start, end });
}

export default function App() {
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(() => !isFirebaseConfigured || !auth);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(() => isDemoModeActive());
  const [view, setView] = useState<AppView>(() => (isDemoModeActive() ? 'app' : 'landing'));
  const [authMode, setAuthMode] = useState<AuthMode>('login');
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [verificationMessage, setVerificationMessage] = useState<string | null>(null);
  const [verificationError, setVerificationError] = useState<string | null>(null);

  const [localUserName, setLocalUserName] = useState<string>(() => loadLocalUserName());
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);

  const [initialLocalTx] = useState<LoadResult<Transaction>>(() => loadStoredTransactionsSafe());
  const [initialLocalCats] = useState<LoadResult<CategoryItem>>(() => loadStoredCategoriesSafe());

  const [transactions, setTransactions] = useState<Transaction[]>(initialLocalTx.items);
  const [categories, setCategories] = useState<CategoryItem[]>(initialLocalCats.items);
  const [storageWarning, setStorageWarning] = useState<string | null>(
    initialLocalTx.error || initialLocalCats.error
  );

  const isOnline = useOnlineStatus();
  const [pendingQueue, setPendingQueue] = useState<PendingSyncItem[]>(() =>
    loadPendingQueue()
  );
  const pendingQueueRef = useRef<PendingSyncItem[]>(pendingQueue);
  pendingQueueRef.current = pendingQueue;
  const syncInFlightRef = useRef(false);
  const [isSyncingQueue, setIsSyncingQueue] = useState(false);

  const [firestoreError, setFirestoreError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isFormPermissionError, setIsFormPermissionError] = useState(false);
  const [isSubmittingTransaction, setIsSubmittingTransaction] = useState(false);

  const [transactionToDelete, setTransactionToDelete] = useState<Transaction | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<CategoryItem | null>(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [viewingCategoryName, setViewingCategoryName] = useState<string | null>(null);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isPrintModalOpen, setIsPrintModalOpen] = useState(false);
  const [printScope, setPrintScope] = useState<'all' | 'filtered' | 'month' | 'custom'>('all');
  const [printDateRange, setPrintDateRange] = useState({
    start: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd'),
  });
  const [printNotice, setPrintNotice] = useState<string | null>(null);
  const [editingTransaction, setEditingTransaction] = useState<Transaction | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | TransactionType>('all');
  const [categoryChartFilter, setCategoryChartFilter] = useState<'all' | TransactionType>('all');
  const [historyDateRange, setHistoryDateRange] = useState({
    start: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    end: format(new Date(), 'yyyy-MM-dd'),
  });

  const [newTransaction, setNewTransaction] = useState(() =>
    createDefaultTransactionForm(initialLocalCats.items, 'income')
  );

  const isCloudMode = Boolean(firebaseUser && firebaseUser.emailVerified && !isDemoMode);

  const connectedUserDisplayName = useMemo(() => {
    if (firebaseUser && !isDemoMode) {
      return firebaseUser.displayName || firebaseUser.email || localUserName;
    }
    return localUserName;
  }, [firebaseUser, isDemoMode, localUserName]);

  const persistLocalTransactions = (nextTransactions: Transaction[]) => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(nextTransactions));
      setStorageWarning(null);
    } catch {
      setStorageWarning(
        'Sauvegarde locale impossible (espace de stockage saturé ou navigateur restreint). Vos modifications restent visibles pendant cette session.'
      );
    }
  };

  const persistLocalCategories = (nextCategories: CategoryItem[]) => {
    try {
      localStorage.setItem(CATEGORIES_STORAGE_KEY, JSON.stringify(nextCategories));
      setStorageWarning(null);
    } catch {
      setStorageWarning(
        'Sauvegarde locale des catégories impossible (stockage saturé ou navigateur restreint).'
      );
    }
  };

  const enqueueSyncChange = useCallback(
    (item: Omit<PendingSyncItem, 'updatedAt'>) => {
      setPendingQueue((prev) => {
        const next = enqueuePendingOperation(prev, item);
        pendingQueueRef.current = next;
        if (!savePendingQueue(next)) {
          setStorageWarning(
            'Impossible de sauvegarder la file de synchronisation dans le stockage local.'
          );
        }
        return next;
      });
    },
    []
  );

  const flushSyncQueue = useCallback(async () => {
    if (!isCloudMode || !firebaseUser || !isOnline) return;
    if (syncInFlightRef.current) return;
    const snapshot = pendingQueueRef.current;
    if (snapshot.length === 0) return;

    syncInFlightRef.current = true;
    setIsSyncingQueue(true);
    try {
      const result = await syncPendingQueueToFirestore(firebaseUser.uid, snapshot);
      const snapshotTimestamps = new Map(
        snapshot.map((entry) => [`${entry.entity}:${entry.id}`, entry.updatedAt])
      );
      const remainingKeys = new Set(
        result.remainingQueue.map((entry) => `${entry.entity}:${entry.id}`)
      );

      setPendingQueue((prev) => {
        const next = prev.filter((entry) => {
          const key = `${entry.entity}:${entry.id}`;
          const snapTs = snapshotTimestamps.get(key);
          if (!snapTs) return true;
          if (remainingKeys.has(key)) return true;
          return entry.updatedAt !== snapTs;
        });
        pendingQueueRef.current = next;
        savePendingQueue(next);
        return next;
      });

      if (result.permissionError) {
        setFirestoreError(result.permissionError);
      } else if (!result.networkError) {
        setFirestoreError(null);
      }
    } finally {
      syncInFlightRef.current = false;
      setIsSyncingQueue(false);
    }
  }, [isCloudMode, firebaseUser, isOnline]);

  const handleSaveLocalUserName = (nextName: string) => {
    const res = saveLocalUserName(nextName);
    setLocalUserName(res.value);
    if (!res.ok) {
      setStorageWarning(
        'Impossible d’enregistrer le nom utilisateur dans le stockage local du navigateur.'
      );
    }
  };

  const openNewTransactionModal = () => {
    setEditingTransaction(null);
    setFormError(null);
    setIsFormPermissionError(false);
    setNewTransaction(createDefaultTransactionForm(categories, 'income'));
    setIsFormOpen(true);
  };

  const closeTransactionModal = () => {
    setIsFormOpen(false);
    setEditingTransaction(null);
    setFormError(null);
    setIsFormPermissionError(false);
    setNewTransaction(createDefaultTransactionForm(categories, 'income'));
  };

  const startEditTransaction = (t: Transaction) => {
    setFormError(null);
    setIsFormPermissionError(false);
    setEditingTransaction(t);
    setNewTransaction({
      description: t.description,
      amount: String(t.amount),
      type: t.type,
      category: t.category || getDefaultCategoryForType(categories, t.type),
      date: t.date,
    });
    setIsFormOpen(true);
  };

  const reloadLocalData = (fallbackToDemo = false) => {
    const txRes = loadStoredTransactionsSafe();
    const catRes = loadStoredCategoriesSafe();
    setStorageWarning(txRes.error || catRes.error);
    setCategories(catRes.items);
    if (fallbackToDemo && !txRes.loaded) {
      setTransactions(createDemoTransactions());
      return;
    }
    setTransactions(txRes.items);
  };

  useEffect(() => {
    if (isFirebaseConfigured) {
      testFirestoreConnection();
    }
    if (!auth) {
      setAuthReady(true);
      return;
    }
    let isInitialEvent = true;
    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
      if (user) {
        setIsDemoMode(false);
        if (isInitialEvent) setView('app');
      } else if (!isDemoModeActive()) {
        setView((prev) => (prev === 'app' ? 'landing' : prev));
      }
      isInitialEvent = false;
    });
    return () => unsubscribe();
  }, []);

  const handleOpenAuth = (mode: AuthMode) => {
    if (firebaseUser) {
      setView('app');
      return;
    }
    setAuthMode(mode);
    setView('auth');
  };

  const handleStartDemo = () => {
    enterDemoMode();
    reloadLocalData(true);
    setFirestoreError(null);
    setFormError(null);
    setIsFormPermissionError(false);
    setIsDemoMode(true);
    setView('app');
  };

  const handleAuthSuccess = () => {
    setIsDemoMode(false);
    setView('app');
  };

  const handleSignOut = async () => {
    await signOutAll();
    closeTransactionModal();
    setTransactionToDelete(null);
    setCategoryToDelete(null);
    setViewingCategoryName(null);
    setIsCategoryModalOpen(false);
    setFirestoreError(null);
    setIsDemoMode(false);
    reloadLocalData();
    setVerificationMessage(null);
    setVerificationError(null);
    setView('landing');
  };

  const handleResendVerification = async () => {
    if (!firebaseUser) return;
    setVerificationBusy(true);
    setVerificationMessage(null);
    setVerificationError(null);
    try {
      await resendVerificationEmail(firebaseUser);
      setVerificationMessage(
        `Un nouvel e-mail de vérification a été envoyé à ${firebaseUser.email}.`
      );
    } catch (err) {
      setVerificationError(
        err instanceof Error ? err.message : 'Impossible de renvoyer l’e-mail.'
      );
    } finally {
      setVerificationBusy(false);
    }
  };

  const handleCheckVerification = async () => {
    if (!firebaseUser) return;
    setVerificationBusy(true);
    setVerificationMessage(null);
    setVerificationError(null);
    try {
      const refreshedUser = await reloadFirebaseUser(firebaseUser);
      setFirebaseUser(refreshedUser);
      if (!refreshedUser.emailVerified) {
        setVerificationError(
          'Votre adresse e-mail n’est pas encore confirmée. Cliquez sur le lien reçu dans votre boîte mail puis réessayez.'
        );
      } else {
        setView('app');
      }
    } catch (err) {
      setVerificationError(
        err instanceof Error ? err.message : 'Impossible de vérifier le statut.'
      );
    } finally {
      setVerificationBusy(false);
    }
  };

  useEffect(() => {
    if (!isCloudMode || !firebaseUser) return;
    setFirestoreError(null);

    const unsubTx = subscribeToTransactions(
      firebaseUser.uid,
      (items) => {
        const merged = applyPendingTransactions(items, pendingQueueRef.current);
        setTransactions(merged);
        persistLocalTransactions(merged);
        setFirestoreError(null);
      },
      (err) => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        setFirestoreError(formatFirestoreUserMessage(err).message);
      }
    );

    const unsubCats = subscribeToCategories(
      firebaseUser.uid,
      (items) => {
        const base = items.length > 0 ? items : createDefaultCategories();
        const merged = applyPendingCategories(base, pendingQueueRef.current);
        setCategories(merged);
        persistLocalCategories(merged);
      },
      (err) => {
        if (typeof navigator !== 'undefined' && !navigator.onLine) return;
        setFirestoreError(formatFirestoreUserMessage(err).message);
      }
    );

    return () => {
      unsubTx();
      unsubCats();
    };
  }, [isCloudMode, firebaseUser]);

  useEffect(() => {
    if (isCloudMode && firebaseUser && isOnline && pendingQueue.length > 0) {
      void flushSyncQueue();
    }
  }, [isCloudMode, firebaseUser, isOnline, pendingQueue.length, flushSyncQueue]);

  const formCategoryOptions = useMemo(() => {
    const names = categories
      .filter((c) => c.type === newTransaction.type)
      .map((c) => c.name);
    const fallbackNames = names.length > 0 ? names : CATEGORIES[newTransaction.type];
    if (newTransaction.category && !fallbackNames.includes(newTransaction.category)) {
      return [newTransaction.category, ...fallbackNames];
    }
    return fallbackNames;
  }, [categories, newTransaction.type, newTransaction.category]);

  const handleTransactionTypeToggle = (nextType: TransactionType) => {
    setFormError(null);
    setIsFormPermissionError(false);
    setNewTransaction((prev) => {
      const validCats = categories.filter((c) => c.type === nextType).map((c) => c.name);
      const nextCategory = validCats.includes(prev.category)
        ? prev.category
        : getDefaultCategoryForType(categories, nextType);
      return { ...prev, type: nextType, category: nextCategory };
    });
  };

  const handleAddTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmittingTransaction) return;

    const trimmedDescription = newTransaction.description.trim();
    if (!trimmedDescription) {
      setFormError('Veuillez saisir une description pour la transaction.');
      setIsFormPermissionError(false);
      return;
    }

    const normalizedAmount = newTransaction.amount
      .trim()
      .replace(/[\s\u00A0\u202F]+/g, '')
      .replace(',', '.');
    const parsedAmount = Number(normalizedAmount);
    if (!normalizedAmount || !Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setFormError('Veuillez saisir un montant valide supérieur à 0.');
      setIsFormPermissionError(false);
      return;
    }

    const trimmedDate = newTransaction.date.trim();
    if (!trimmedDate || !isValid(parseISO(trimmedDate))) {
      setFormError('Veuillez sélectionner une date valide.');
      setIsFormPermissionError(false);
      return;
    }

    const trimmedCategory =
      newTransaction.category.trim() ||
      getDefaultCategoryForType(categories, newTransaction.type);

    setFormError(null);
    setIsFormPermissionError(false);

    const payload = {
      description: trimmedDescription,
      amount: parsedAmount,
      type: newTransaction.type,
      category: trimmedCategory,
      date: trimmedDate,
    };

    if (editingTransaction) {
      const targetId = editingTransaction.id;
      setTransactions((prev) => {
        const next = prev.map((t) =>
          t.id === targetId ? { ...t, ...payload } : t
        );
        persistLocalTransactions(next);
        return next;
      });
      enqueueSyncChange({
        id: targetId,
        entity: 'transaction',
        action: 'update',
        payload,
      });
    } else {
      const newId = generateLocalId('tx');
      const transaction: Transaction = {
        id: newId,
        ...payload,
      };
      setTransactions((prev) => {
        const next = [transaction, ...prev];
        persistLocalTransactions(next);
        return next;
      });
      enqueueSyncChange({
        id: newId,
        entity: 'transaction',
        action: 'create',
        payload,
      });
    }

    closeTransactionModal();
    if (isCloudMode && firebaseUser && isOnline) {
      void flushSyncQueue();
    }
  };

  const confirmDeleteTransaction = async () => {
    if (!transactionToDelete) return;
    const targetId = transactionToDelete.id;
    setTransactionToDelete(null);

    if (editingTransaction?.id === targetId) {
      closeTransactionModal();
    }

    setTransactions((prev) => {
      const next = prev.filter((t) => t.id !== targetId);
      persistLocalTransactions(next);
      return next;
    });

    enqueueSyncChange({
      id: targetId,
      entity: 'transaction',
      action: 'delete',
      payload: null,
    });

    if (isCloudMode && firebaseUser && isOnline) {
      void flushSyncQueue();
    }
  };

  const handleAddCategory = async (
    rawName: string,
    type: TransactionType
  ): Promise<string | null> => {
    const trimmed = rawName.trim().slice(0, 80);
    if (!trimmed) return 'Veuillez saisir un nom de catégorie.';

    const exists = categories.some(
      (c) => c.type === type && c.name.toLowerCase() === trimmed.toLowerCase()
    );
    if (exists) return 'Cette catégorie existe déjà pour ce type d’opération.';

    const nextCat: CategoryItem = {
      id: generateLocalId('cat'),
      name: trimmed,
      type,
    };
    setCategories((prev) => {
      const next = [...prev, nextCat];
      persistLocalCategories(next);
      return next;
    });

    enqueueSyncChange({
      id: nextCat.id,
      entity: 'category',
      action: 'create',
      payload: { name: trimmed, type },
    });

    if (isCloudMode && firebaseUser && isOnline) {
      void flushSyncQueue();
    }
    return null;
  };

  const handleRenameCategory = async (
    category: CategoryItem,
    rawNextName: string
  ): Promise<string | null> => {
    const nextName = rawNextName.trim().slice(0, 80);
    if (!nextName) return 'Le nom de la catégorie ne peut pas être vide.';
    if (nextName === category.name) return null;

    const duplicate = categories.some(
      (c) =>
        c.id !== category.id &&
        c.type === category.type &&
        c.name.toLowerCase() === nextName.toLowerCase()
    );
    if (duplicate) return 'Une autre catégorie porte déjà ce nom.';

    const oldName = category.name;

    setCategories((prev) => {
      const next = prev.map((c) =>
        c.id === category.id ? { ...c, name: nextName } : c
      );
      persistLocalCategories(next);
      return next;
    });
    setTransactions((prev) => {
      const next = prev.map((t) =>
        t.category === oldName && t.type === category.type
          ? { ...t, category: nextName }
          : t
      );
      persistLocalTransactions(next);
      return next;
    });
    if (viewingCategoryName === oldName) setViewingCategoryName(nextName);

    enqueueSyncChange({
      id: category.id,
      entity: 'category',
      action: 'update',
      payload: { name: nextName, type: category.type, oldName },
    });

    if (isCloudMode && firebaseUser && isOnline) {
      void flushSyncQueue();
    }
    return null;
  };

  const confirmDeleteCategory = async () => {
    if (!categoryToDelete) return;
    const target = categoryToDelete;
    setCategoryToDelete(null);
    if (viewingCategoryName === target.name) setViewingCategoryName(null);

    setCategories((prev) => {
      const next = prev.filter((c) => c.id !== target.id);
      persistLocalCategories(next);
      return next;
    });

    enqueueSyncChange({
      id: target.id,
      entity: 'category',
      action: 'delete',
      payload: null,
    });

    if (isCloudMode && firebaseUser && isOnline) {
      void flushSyncQueue();
    }
  };

  const triggerNativePrint = () => {
    setPrintNotice(null);
    let beforePrintFired = false;
    const onBeforePrint = () => {
      beforePrintFired = true;
    };
    window.addEventListener('beforeprint', onBeforePrint, { once: true });
    const start = Date.now();
    try {
      window.focus();
      window.print();
    } catch {
      // Blocked by sandboxed iframe
    }
    const elapsed = Date.now() - start;
    window.removeEventListener('beforeprint', onBeforePrint);
    if (!beforePrintFired && elapsed < 50) {
      setPrintNotice(
        "L'aperçu intégré bloque la boîte d'impression du navigateur. Utilisez « Télécharger PDF » ou « Exporter CSV » pour enregistrer votre rapport, ou ouvrez l'application dans un nouvel onglet (Ctrl+P)."
      );
    }
  };

  const handleOpenPrintPreview = () => {
    setPrintNotice(null);
    setPrintScope(searchTerm.trim() || filterType !== 'all' ? 'filtered' : 'all');
    setIsPrintModalOpen(true);
  };

  const handleDownloadPdf = (
    items: Transaction[],
    title: string,
    subtitle: string,
    filenamePrefix = 'cahier-de-caisse'
  ) => {
    exportReportPdf(items, title, subtitle, filenamePrefix, connectedUserDisplayName);
  };

  const handleDownloadCsv = (
    items: Transaction[],
    filenamePrefix = 'cahier-de-caisse'
  ) => {
    exportTransactionsCsv(items, filenamePrefix);
  };

  const stats = useMemo(() => {
    const income = transactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);
    const expenses = transactions
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);
    return { income, expenses, balance: income - expenses };
  }, [transactions]);

  const filteredTransactions = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return transactions
      .filter((t) => {
        const matchesSearch =
          !q ||
          t.description.toLowerCase().includes(q) ||
          (t.category || '').toLowerCase().includes(q);
        const matchesType = filterType === 'all' || t.type === filterType;
        return matchesSearch && matchesType;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, searchTerm, filterType]);

  const categoryTransactions = useMemo(() => {
    if (!viewingCategoryName) return [];
    return transactions
      .filter((t) => t.category === viewingCategoryName)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, viewingCategoryName]);

  const historyTransactions = useMemo(() => {
    return transactions
      .filter((t) => isDateInRange(t.date, historyDateRange.start, historyDateRange.end))
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, historyDateRange]);

  const printTransactions = useMemo(() => {
    let list: Transaction[] = transactions;
    if (printScope === 'filtered') {
      list = filteredTransactions;
    } else if (printScope === 'month') {
      const monthStart = format(startOfMonth(new Date()), 'yyyy-MM-dd');
      const monthEnd = format(endOfMonth(new Date()), 'yyyy-MM-dd');
      list = transactions.filter((t) => isDateInRange(t.date, monthStart, monthEnd));
    } else if (printScope === 'custom') {
      list = transactions.filter((t) =>
        isDateInRange(t.date, printDateRange.start, printDateRange.end)
      );
    }
    return [...list].sort((a, b) => b.date.localeCompare(a.date));
  }, [transactions, filteredTransactions, printScope, printDateRange]);

  const printStats = useMemo(() => {
    const income = printTransactions
      .filter((t) => t.type === 'income')
      .reduce((acc, t) => acc + t.amount, 0);
    const expenses = printTransactions
      .filter((t) => t.type === 'expense')
      .reduce((acc, t) => acc + t.amount, 0);
    return { income, expenses, balance: income - expenses };
  }, [printTransactions]);

  const printCategorySummary = useMemo(
    () => buildCategorySummary(printTransactions),
    [printTransactions]
  );

  const printScopeLabel = useMemo(() => {
    if (printScope === 'filtered') return 'Transactions filtrées';
    if (printScope === 'month') {
      return `Mois en cours (${format(new Date(), 'MMMM yyyy', { locale: fr })})`;
    }
    if (printScope === 'custom') {
      return `Du ${formatDateSafe(printDateRange.start, 'dd/MM/yyyy')} au ${formatDateSafe(printDateRange.end, 'dd/MM/yyyy')}`;
    }
    return 'Toutes les transactions';
  }, [printScope, printDateRange]);

  const chartData = useMemo(() => {
    const last30Days = Array.from({ length: 30 }, (_, i) => {
      const d = new Date();
      d.setDate(d.getDate() - (29 - i));
      return format(d, 'yyyy-MM-dd');
    });
    return last30Days.map((date) => {
      const dayTransactions = transactions.filter((t) => t.date === date);
      const income = dayTransactions
        .filter((t) => t.type === 'income')
        .reduce((acc, t) => acc + t.amount, 0);
      const expense = dayTransactions
        .filter((t) => t.type === 'expense')
        .reduce((acc, t) => acc + t.amount, 0);
      return {
        date: format(parseISO(date), 'dd MMM', { locale: fr }),
        income,
        expense,
      };
    });
  }, [transactions]);

  const pieData = useMemo(() => {
    const scoped =
      categoryChartFilter === 'all'
        ? transactions
        : transactions.filter((t) => t.type === categoryChartFilter);
    const totals = new Map<string, number>();
    for (const t of scoped) {
      const key = t.category?.trim() || 'Sans catégorie';
      totals.set(key, (totals.get(key) ?? 0) + t.amount);
    }
    const totalSum = Array.from(totals.values()).reduce((acc, val) => acc + val, 0);
    return Array.from(totals.entries())
      .map(([name, value]) => ({
        name,
        value,
        percent: totalSum > 0 ? (value / totalSum) * 100 : 0,
      }))
      .sort((a, b) => b.value - a.value);
  }, [transactions, categoryChartFilter]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (transactionToDelete) {
        setTransactionToDelete(null);
      } else if (categoryToDelete) {
        setCategoryToDelete(null);
      } else if (isUserModalOpen) {
        setIsUserModalOpen(false);
      } else if (isFormOpen) {
        closeTransactionModal();
      } else if (viewingCategoryName) {
        setViewingCategoryName(null);
      } else if (isCategoryModalOpen) {
        setIsCategoryModalOpen(false);
      } else if (isPrintModalOpen) {
        setIsPrintModalOpen(false);
      } else if (isHistoryModalOpen) {
        setIsHistoryModalOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    transactionToDelete,
    categoryToDelete,
    isUserModalOpen,
    isFormOpen,
    viewingCategoryName,
    isCategoryModalOpen,
    isPrintModalOpen,
    isHistoryModalOpen,
  ]);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-slate-50 flex items-center justify-center p-6 font-sans">
        <div className="flex items-center gap-3 text-slate-600 text-sm font-medium">
          <Loader2 className="w-5 h-5 animate-spin text-sky-500" />
          <span>Vérification de la session...</span>
        </div>
      </div>
    );
  }

  if (view === 'landing') {
    return <LandingPage onOpenAuth={handleOpenAuth} onStartDemo={handleStartDemo} />;
  }

  if (firebaseUser && !firebaseUser.emailVerified && !isDemoMode) {
    return (
      <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
        <header className="bg-white border-b border-slate-200">
          <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setView('landing')}
              className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 cursor-pointer"
            >
              <span className="bg-sky-500 p-1.5 rounded-lg inline-flex items-center justify-center">
                <Wallet className="w-5 h-5 text-white" />
              </span>
              <span>Cahier de Caisse</span>
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors text-sm font-medium border border-slate-200 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Se déconnecter</span>
            </button>
          </div>
        </header>
        <main className="flex-1 flex items-center justify-center p-4 sm:p-6">
          <div className="w-full max-w-lg bg-white rounded-2xl border border-slate-200 shadow-sm p-6 sm:p-8 space-y-6">
            <div className="w-12 h-12 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center">
              <MailCheck className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="text-2xl font-bold text-slate-900">Vérifiez votre adresse e-mail</h1>
              <p className="text-sm text-slate-600 leading-relaxed">
                Un lien de confirmation a été envoyé à{' '}
                <strong className="text-slate-900">{firebaseUser.email}</strong>. Confirmez votre
                adresse e-mail pour accéder à votre caisse sécurisée.
              </p>
            </div>
            {verificationMessage && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm">
                {verificationMessage}
              </div>
            )}
            {verificationError && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{verificationError}</span>
              </div>
            )}
            <div className="flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                disabled={verificationBusy}
                onClick={handleCheckVerification}
                className="flex-1 py-2.5 px-4 bg-sky-500 hover:bg-sky-600 disabled:opacity-60 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                {verificationBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4" />
                )}
                <span>J’ai vérifié mon e-mail</span>
              </button>
              <button
                type="button"
                disabled={verificationBusy}
                onClick={handleResendVerification}
                className="flex-1 py-2.5 px-4 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-semibold rounded-xl border border-slate-200 transition-colors text-sm cursor-pointer"
              >
                Renvoyer l’e-mail de vérification
              </button>
            </div>
            <div className="pt-4 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <button
                type="button"
                onClick={handleStartDemo}
                className="text-sky-600 hover:underline font-medium cursor-pointer"
              >
                Utiliser le Mode Démo local en attendant
              </button>
              <button
                type="button"
                onClick={handleSignOut}
                className="text-slate-600 hover:text-rose-600 font-medium cursor-pointer"
              >
                Se déconnecter
              </button>
            </div>
          </div>
        </main>
      </div>
    );
  }

  const isAuthorizedForApp = Boolean(
    (firebaseUser && firebaseUser.emailVerified) || isDemoMode
  );

  if (view === 'auth' || !isAuthorizedForApp) {
    return (
      <AuthPage
        initialMode={authMode}
        onBackToLanding={() => setView('landing')}
        onAuthSuccess={handleAuthSuccess}
        onStartDemo={handleStartDemo}
      />
    );
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setView('landing')}
              title="Retour à la page d'accueil"
              className="flex items-center gap-2 text-left cursor-pointer shrink-0"
            >
              <div className="bg-sky-500 p-1.5 sm:p-2 rounded-lg">
                <Wallet className="text-white w-5 h-5 sm:w-6 sm:h-6" />
              </div>
              <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap">
                Cahier de Caisse
              </h1>
            </button>

            <button
              type="button"
              onClick={() => setIsUserModalOpen(true)}
              title="Modifier le nom de l'utilisateur"
              className="hidden sm:inline-flex items-center gap-2 ml-1 pl-3 pr-2.5 py-1.5 border-l border-slate-200 rounded-r-lg text-xs font-medium text-slate-700 hover:bg-slate-100 hover:text-sky-700 transition-colors min-w-0 cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <UserIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate max-w-[200px]">
                Connecté :{' '}
                <strong className="font-semibold text-slate-900">{connectedUserDisplayName}</strong>
              </span>
            </button>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={handleOpenPrintPreview}
              title="Rapports, impression et exports PDF / CSV"
              className="hidden md:flex items-center gap-1.5 px-3 py-2 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors text-sm font-medium border border-slate-200 no-print cursor-pointer whitespace-nowrap"
            >
              <FileText className="w-4 h-4" />
              <span className="hidden xl:inline">Rapports & Export</span>
              <span className="xl:hidden">Rapports</span>
            </button>
            <button
              type="button"
              onClick={() => setIsHistoryModalOpen(true)}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors text-sm font-medium border border-slate-200 no-print cursor-pointer whitespace-nowrap"
            >
              <History className="w-4 h-4" />
              <span>Historique</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="hidden md:flex items-center gap-1.5 px-3 py-2 text-slate-700 hover:bg-slate-100 rounded-lg transition-colors text-sm font-medium border border-slate-200 no-print cursor-pointer whitespace-nowrap"
            >
              <Tags className="w-4 h-4" />
              <span>Catégories</span>
            </button>
            <button
              type="button"
              onClick={openNewTransactionModal}
              className="hidden md:flex bg-sky-500 hover:bg-sky-600 text-white px-3.5 py-2 rounded-lg items-center gap-1.5 transition-colors text-sm font-semibold shadow-sm no-print cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span className="hidden xl:inline">Nouvelle Transaction</span>
              <span className="xl:hidden">Ajouter</span>
            </button>
            <button
              type="button"
              onClick={() => setView('landing')}
              title="Accueil"
              aria-label="Accueil"
              className="flex items-center gap-1.5 px-2.5 py-2 text-slate-600 hover:bg-slate-100 rounded-lg transition-colors text-sm font-medium no-print cursor-pointer whitespace-nowrap"
            >
              <Home className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={handleSignOut}
              title="Déconnexion"
              aria-label="Déconnexion"
              className="flex items-center gap-1.5 px-2.5 py-2 text-slate-600 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors text-sm font-medium border border-slate-200 no-print cursor-pointer whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {(!isOnline || isSyncingQueue || pendingQueue.length > 0) && (
          <div
            role="status"
            aria-live="polite"
            className={cn(
              'border-t text-xs font-medium no-print',
              !isOnline
                ? 'bg-amber-50 border-amber-200 text-amber-900'
                : isSyncingQueue
                  ? 'bg-sky-50 border-sky-200 text-sky-900'
                  : 'bg-slate-50 border-slate-200 text-slate-700'
            )}
          >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {!isOnline ? (
                  <>
                    <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span>Hors ligne — travail local actif</span>
                    {pendingQueue.length > 0 && (
                      <span className="text-amber-700">
                        · {pendingQueue.length} modification
                        {pendingQueue.length > 1 ? 's' : ''} en attente
                      </span>
                    )}
                  </>
                ) : isSyncingQueue ? (
                  <>
                    <RefreshCw className="w-3.5 h-3.5 text-sky-600 animate-spin shrink-0" />
                    <span>Synchronisation avec Firestore en cours...</span>
                  </>
                ) : (
                  <>
                    <CloudUpload className="w-3.5 h-3.5 text-sky-600 shrink-0" />
                    <span>
                      {pendingQueue.length} modification
                      {pendingQueue.length > 1 ? 's' : ''} en attente de synchronisation
                      {!isCloudMode ? ' (mode local)' : ''}
                    </span>
                  </>
                )}
              </div>
              {isOnline && isCloudMode && pendingQueue.length > 0 && !isSyncingQueue && (
                <button
                  type="button"
                  onClick={() => void flushSyncQueue()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-white border border-slate-200 hover:bg-slate-100 text-sky-700 font-semibold transition-colors cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Synchroniser</span>
                </button>
              )}
            </div>
          </div>
        )}

        <nav
          aria-label="Navigation rapide"
          className="md:hidden border-t border-slate-100 bg-slate-50/90 px-3 py-2 space-y-2 no-print"
        >
          <div className="sm:hidden flex items-center justify-between">
            <button
              type="button"
              onClick={() => setIsUserModalOpen(true)}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 truncate cursor-pointer"
            >
              <span className="w-2 h-2 rounded-full bg-emerald-500 shrink-0" aria-hidden="true" />
              <UserIcon className="w-3.5 h-3.5 text-slate-500 shrink-0" />
              <span className="truncate">
                Connecté :{' '}
                <strong className="font-semibold text-slate-900">{connectedUserDisplayName}</strong>
              </span>
            </button>
          </div>
          <div className="flex items-center gap-1.5 overflow-x-auto">
            <button
              type="button"
              onClick={handleOpenPrintPreview}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-white text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-semibold border border-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-sky-600" />
              <span>Rapports</span>
            </button>
            <button
              type="button"
              onClick={() => setIsHistoryModalOpen(true)}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-white text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-semibold border border-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <History className="w-3.5 h-3.5 text-sky-600" />
              <span>Historique</span>
            </button>
            <button
              type="button"
              onClick={() => setIsCategoryModalOpen(true)}
              className="flex items-center justify-center gap-1.5 px-2.5 py-2 bg-white text-slate-700 hover:bg-slate-100 rounded-lg text-xs font-semibold border border-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Tags className="w-3.5 h-3.5 text-sky-600" />
              <span>Catégories</span>
            </button>
            <button
              type="button"
              onClick={openNewTransactionModal}
              className="ml-auto flex items-center justify-center gap-1.5 px-3 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-lg text-xs font-semibold shadow-sm whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Ajouter</span>
            </button>
          </div>
        </nav>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {storageWarning && !isCloudMode && (
          <div
            role="status"
            className="mb-6 p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex items-start justify-between gap-4 no-print"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <div className="font-semibold">Stockage local limité</div>
                <div className="text-xs text-amber-800 mt-0.5">{storageWarning}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setStorageWarning(null)}
              className="text-xs font-semibold text-amber-800 hover:underline shrink-0 cursor-pointer"
            >
              Masquer
            </button>
          </div>
        )}

        {firestoreError && (
          <div
            role="alert"
            className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex flex-col sm:flex-row sm:items-start justify-between gap-4 no-print"
          >
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-semibold">Erreur de synchronisation Firestore</div>
                <div className="text-xs text-rose-700 leading-relaxed">{firestoreError}</div>
              </div>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={handleStartDemo}
                className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 text-xs font-semibold transition-colors cursor-pointer"
              >
                Passer en Mode Démo local
              </button>
              <button
                type="button"
                onClick={() => setFirestoreError(null)}
                className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer"
              >
                Masquer
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-sky-50 rounded-lg">
                <Wallet className="w-6 h-6 text-sky-500" />
              </div>
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Solde Actuel
              </span>
            </div>
            <div
              className={cn(
                'text-3xl font-bold tabular-nums',
                stats.balance >= 0 ? 'text-slate-900' : 'text-rose-600'
              )}
            >
              {formatCurrency(stats.balance)}
            </div>
            <div className="mt-2 text-sm text-slate-500">Total disponible</div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.06 }}
            className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-emerald-50 rounded-lg">
                <TrendingUp className="w-6 h-6 text-emerald-600" />
              </div>
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Total Recettes
              </span>
            </div>
            <div className="text-3xl font-bold text-emerald-600 tabular-nums">
              {formatCurrency(stats.income)}
            </div>
            <div className="mt-2 flex items-center gap-1 text-sm text-emerald-600">
              <ArrowUpRight className="w-4 h-4" />
              <span>Entrées d’argent</span>
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.12 }}
            className="bg-white p-6 rounded-2xl shadow-sm border border-slate-200"
          >
            <div className="flex items-center justify-between mb-4">
              <div className="p-2 bg-rose-50 rounded-lg">
                <TrendingDown className="w-6 h-6 text-rose-600" />
              </div>
              <span className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                Total Dépenses
              </span>
            </div>
            <div className="text-3xl font-bold text-rose-600 tabular-nums">
              {formatCurrency(stats.expenses)}
            </div>
            <div className="mt-2 flex items-center gap-1 text-sm text-rose-600">
              <ArrowDownRight className="w-4 h-4" />
              <span>Sorties d’argent</span>
            </div>
          </motion.div>
        </div>

        <div className="space-y-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            <div className="lg:col-span-7 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
                <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-900">
                  <LayoutDashboard className="w-5 h-5 text-sky-500" />
                  Aperçu des 30 derniers jours
                </h2>
                <div className="flex items-center gap-4 text-xs font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    Recettes
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                    Dépenses
                  </span>
                </div>
              </div>
              <div className="h-[300px] w-full flex-1">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData}>
                    <defs>
                      <linearGradient id="colorIncome" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.16} />
                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                      </linearGradient>
                      <linearGradient id="colorExpense" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ef4444" stopOpacity={0.16} />
                        <stop offset="95%" stopColor="#ef4444" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f1f5f9" />
                    <XAxis
                      dataKey="date"
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      minTickGap={30}
                    />
                    <YAxis
                      axisLine={false}
                      tickLine={false}
                      tick={{ fontSize: 12, fill: '#64748b' }}
                      tickFormatter={(value: number) =>
                        value === 0
                          ? '0'
                          : Math.abs(value) >= 1000
                            ? `${Math.round(value / 100) / 10}k`
                            : String(value)
                      }
                    />
                    <Tooltip
                      formatter={(value, name) => [
                        formatCurrency(Number(value ?? 0)),
                        name === 'income' || name === 'Recettes' ? 'Recettes' : 'Dépenses',
                      ]}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        boxShadow: '0 4px 12px -2px rgb(15 23 42 / 0.08)',
                        fontSize: '13px',
                      }}
                      labelStyle={{ fontWeight: 600, color: '#0f172a', marginBottom: '4px' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="income"
                      name="Recettes"
                      stroke="#10b981"
                      fillOpacity={1}
                      fill="url(#colorIncome)"
                      strokeWidth={2}
                    />
                    <Area
                      type="monotone"
                      dataKey="expense"
                      name="Dépenses"
                      stroke="#ef4444"
                      fillOpacity={1}
                      fill="url(#colorExpense)"
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 bg-white p-6 rounded-2xl shadow-sm border border-slate-200 flex flex-col">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
                <h2 className="text-lg font-semibold flex items-center gap-2 text-slate-900">
                  <PieChartIcon className="w-5 h-5 text-sky-500" />
                  Répartition par catégorie
                </h2>
                <div className="flex p-1 bg-slate-100 rounded-lg gap-0.5">
                  {[
                    { id: 'all', label: 'Tout' },
                    { id: 'income', label: 'Recettes' },
                    { id: 'expense', label: 'Dépenses' },
                  ].map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setCategoryChartFilter(tab.id as 'all' | TransactionType)}
                      className={cn(
                        'px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap',
                        categoryChartFilter === tab.id
                          ? 'bg-white text-sky-600 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      )}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {pieData.length === 0 ? (
                <div className="flex-1 min-h-[260px] flex flex-col items-center justify-center text-center text-sm text-slate-500 px-4">
                  <p>Aucune opération à répartir pour ce filtre.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-4 flex-1">
                  <div className="h-[200px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          cx="50%"
                          cy="50%"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={2}
                        >
                          {pieData.map((entry, idx) => (
                            <Cell
                              key={entry.name}
                              fill={PIE_COLORS[idx % PIE_COLORS.length]}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value, name, item) => {
                            const pct =
                              typeof item?.payload?.percent === 'number'
                                ? ` (${item.payload.percent.toFixed(1)}%)`
                                : '';
                            return [`${formatCurrency(Number(value ?? 0))}${pct}`, String(name)];
                          }}
                          contentStyle={{
                            borderRadius: '12px',
                            border: '1px solid #e2e8f0',
                            boxShadow: '0 4px 12px -2px rgb(15 23 42 / 0.08)',
                            fontSize: '13px',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2 max-h-[150px] overflow-y-auto pr-1">
                    {pieData.map((entry, idx) => (
                      <button
                        key={entry.name}
                        type="button"
                        onClick={() => setViewingCategoryName(entry.name)}
                        className="w-full flex items-center justify-between gap-2 text-xs py-1.5 px-2 rounded-lg hover:bg-slate-50 transition-colors text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: PIE_COLORS[idx % PIE_COLORS.length] }}
                          />
                          <span className="font-medium text-slate-800 truncate">{entry.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 tabular-nums">
                          <span className="text-slate-500 font-medium">
                            {entry.percent.toFixed(1)}%
                          </span>
                          <span className="font-semibold text-slate-900">
                            {formatCurrency(entry.value)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
            <div className="p-6 border-b border-slate-100">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <h2 className="text-lg font-semibold text-slate-900">Transactions Récentes</h2>
                <div className="flex items-center gap-2">
                  <div className="relative flex-1 sm:w-72">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                    <input
                      type="text"
                      placeholder="Rechercher description ou catégorie..."
                      value={searchTerm}
                      onChange={(e) => setSearchTerm(e.target.value)}
                      className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                    />
                  </div>
                  <select
                    value={filterType}
                    onChange={(e) => setFilterType(e.target.value as 'all' | TransactionType)}
                    aria-label="Filtrer par type"
                    className="bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                  >
                    <option value="all">Tous</option>
                    <option value="income">Recettes</option>
                    <option value="expense">Dépenses</option>
                  </select>
                </div>
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="bg-slate-50/50">
                    <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Description
                    </th>
                    <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Catégorie
                    </th>
                    <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                      Montant
                    </th>
                    <th className="px-6 py-4 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  <AnimatePresence initial={false}>
                    {filteredTransactions.map((t) => (
                      <motion.tr
                        key={t.id}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0, x: -20 }}
                        className="hover:bg-slate-50/50 transition-colors group"
                      >
                        <td className="px-6 py-4 text-sm text-slate-600 whitespace-nowrap">
                          {formatDateSafe(t.date, 'dd MMM yyyy', true)}
                        </td>
                        <td className="px-6 py-4">
                          <div className="text-sm font-medium text-slate-900">{t.description}</div>
                        </td>
                        <td className="px-6 py-4 whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setViewingCategoryName(t.category)}
                            className="text-xs font-medium text-slate-600 hover:text-sky-600 hover:underline underline-offset-2 transition-colors cursor-pointer"
                          >
                            {t.category}
                          </button>
                        </td>
                        <td
                          className={cn(
                            'px-6 py-4 text-sm font-bold text-right whitespace-nowrap tabular-nums',
                            t.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                          )}
                        >
                          {t.type === 'income' ? '+' : '-'} {formatCurrency(t.amount)}
                        </td>
                        <td className="px-6 py-4 text-right">
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => startEditTransaction(t)}
                              title="Modifier la transaction"
                              aria-label={`Modifier ${t.description}`}
                              className="p-2 text-slate-500 sm:text-slate-400 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500/40 cursor-pointer"
                            >
                              <Edit2 className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setTransactionToDelete(t)}
                              title="Supprimer la transaction"
                              aria-label={`Supprimer ${t.description}`}
                              className="p-2 text-slate-500 sm:text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-all opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-500/40 cursor-pointer"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </AnimatePresence>
                  {filteredTransactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                        Aucune transaction trouvée.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-sky-500 p-6 rounded-2xl shadow-sm text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <h3 className="font-bold text-base mb-1">Conseil de gestion</h3>
              <p className="text-sky-100 text-sm leading-relaxed">
                Suivez régulièrement vos entrées et sorties par catégorie pour garder une visibilité
                totale sur votre trésorerie en FCFA.
              </p>
            </div>
          </div>
        </div>
      </main>

      <CategoryManagerModal
        isOpen={isCategoryModalOpen}
        categories={categories}
        transactions={transactions}
        onClose={() => setIsCategoryModalOpen(false)}
        onAddCategory={handleAddCategory}
        onRenameCategory={handleRenameCategory}
        onRequestDeleteCategory={(cat) => setCategoryToDelete(cat)}
        onViewCategoryTransactions={(catName) => setViewingCategoryName(catName)}
      />

      <CategoryTransactionsModal
        categoryName={viewingCategoryName}
        transactions={categoryTransactions}
        formatDate={(d) => formatDateSafe(d, 'dd MMM yyyy', true)}
        onClose={() => setViewingCategoryName(null)}
        onEditTransaction={startEditTransaction}
        onDeleteTransaction={(t) => setTransactionToDelete(t)}
        onExportCsv={handleDownloadCsv}
        onExportPdf={handleDownloadPdf}
      />

      <UserProfileModal
        isOpen={isUserModalOpen}
        currentName={connectedUserDisplayName}
        isFirebaseAccount={Boolean(firebaseUser && !isDemoMode)}
        firebaseEmail={firebaseUser?.email}
        onClose={() => setIsUserModalOpen(false)}
        onSaveLocalName={handleSaveLocalUserName}
      />

      <HistoryModal
        isOpen={isHistoryModalOpen}
        transactions={historyTransactions}
        dateRange={historyDateRange}
        userName={connectedUserDisplayName}
        printNotice={printNotice}
        formatDateShort={(d) => formatDateSafe(d, 'dd MMM yyyy', true)}
        formatDateSlash={(d) => formatDateSafe(d, 'dd/MM/yyyy')}
        onChangeDateRange={setHistoryDateRange}
        onEditTransaction={startEditTransaction}
        onDeleteTransaction={(t) => setTransactionToDelete(t)}
        onDownloadCsv={() => handleDownloadCsv(historyTransactions, 'historique-caisse')}
        onDownloadPdf={() =>
          handleDownloadPdf(
            historyTransactions,
            'Historique des Transactions',
            `Période : Du ${formatDateSafe(historyDateRange.start, 'dd/MM/yyyy')} au ${formatDateSafe(historyDateRange.end, 'dd/MM/yyyy')}`,
            'historique-caisse'
          )
        }
        onPrint={triggerNativePrint}
        onClose={() => setIsHistoryModalOpen(false)}
      />

      <ReportPrintModal
        isOpen={isPrintModalOpen}
        scope={printScope}
        scopeLabel={printScopeLabel}
        dateRange={printDateRange}
        userName={connectedUserDisplayName}
        transactions={printTransactions}
        categorySummary={printCategorySummary}
        stats={printStats}
        printNotice={printNotice}
        formatDateSlash={(d) => formatDateSafe(d, 'dd/MM/yyyy')}
        onChangeScope={setPrintScope}
        onChangeDateRange={setPrintDateRange}
        onDownloadCsv={() => handleDownloadCsv(printTransactions, 'rapport-caisse')}
        onDownloadPdf={() =>
          handleDownloadPdf(
            printTransactions,
            'Rapport de Caisse',
            printScopeLabel,
            'rapport-caisse'
          )
        }
        onPrint={triggerNativePrint}
        onClose={() => setIsPrintModalOpen(false)}
      />

      {/* Transaction Add / Edit Modal Form */}
      <AnimatePresence>
        {isFormOpen && (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={closeTransactionModal}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
            >
              <div className="p-6 border-b border-slate-100 flex items-center justify-between">
                <h2 className="text-xl font-bold">
                  {editingTransaction ? 'Modifier la Transaction' : 'Nouvelle Transaction'}
                </h2>
                <button
                  type="button"
                  onClick={closeTransactionModal}
                  aria-label="Fermer le formulaire"
                  className="p-2 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
                >
                  <Plus className="w-5 h-5 rotate-45 text-slate-500" />
                </button>
              </div>

              <form noValidate onSubmit={handleAddTransaction} className="p-6 space-y-4">
                {formError && (
                  <div
                    role="alert"
                    className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs space-y-2.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                      <span className="leading-relaxed">{formError}</span>
                    </div>
                    {isFormPermissionError && isCloudMode && (
                      <button
                        type="button"
                        onClick={() => {
                          closeTransactionModal();
                          handleStartDemo();
                        }}
                        className="w-full py-2 px-3 rounded-lg bg-white border border-rose-200 text-rose-700 hover:bg-rose-100 font-semibold transition-colors cursor-pointer"
                      >
                        Basculer en Mode Démo local (enregistrement immédiat)
                      </button>
                    )}
                  </div>
                )}

                <div className="flex p-1 bg-slate-100 rounded-xl">
                  <button
                    type="button"
                    onClick={() => handleTransactionTypeToggle('income')}
                    className={cn(
                      'flex-1 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer',
                      newTransaction.type === 'income'
                        ? 'bg-white text-emerald-600 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    )}
                  >
                    Recette
                  </button>
                  <button
                    type="button"
                    onClick={() => handleTransactionTypeToggle('expense')}
                    className={cn(
                      'flex-1 py-2 rounded-lg text-sm font-semibold transition-all cursor-pointer',
                      newTransaction.type === 'expense'
                        ? 'bg-white text-rose-600 shadow-sm'
                        : 'text-slate-500 hover:text-slate-700'
                    )}
                  >
                    Dépense
                  </button>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500 uppercase">
                    Description
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="Ex: Vente de marchandises"
                    value={newTransaction.description}
                    onChange={(e) => {
                      setFormError(null);
                      setIsFormPermissionError(false);
                      setNewTransaction((prev) => ({ ...prev, description: e.target.value }));
                    }}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-500 uppercase">
                    Catégorie
                  </label>
                  <select
                    value={newTransaction.category}
                    onChange={(e) => {
                      setFormError(null);
                      setIsFormPermissionError(false);
                      setNewTransaction((prev) => ({ ...prev, category: e.target.value }));
                    }}
                    className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                  >
                    {formCategoryOptions.map((catName) => (
                      <option key={catName} value={catName}>
                        {catName}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500 uppercase">
                      Montant (XOF)
                    </label>
                    <input
                      type="text"
                      inputMode="decimal"
                      required
                      placeholder="Ex: 25000"
                      value={newTransaction.amount}
                      onChange={(e) => {
                        setFormError(null);
                        setIsFormPermissionError(false);
                        setNewTransaction((prev) => ({ ...prev, amount: e.target.value }));
                      }}
                      className="w-full px-4 py-2 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-semibold text-slate-500 uppercase">Date</label>
                    <div className="relative">
                      <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400" />
                      <input
                        type="date"
                        required
                        value={newTransaction.date}
                        onChange={(e) => {
                          setFormError(null);
                          setIsFormPermissionError(false);
                          setNewTransaction((prev) => ({ ...prev, date: e.target.value }));
                        }}
                        className="w-full pl-10 pr-4 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                      />
                    </div>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmittingTransaction}
                  className={cn(
                    'w-full py-3 rounded-xl text-white font-bold shadow-lg transition-all active:scale-[0.98] disabled:opacity-60 mt-4 cursor-pointer',
                    newTransaction.type === 'income'
                      ? 'bg-emerald-600 hover:bg-emerald-700'
                      : 'bg-rose-600 hover:bg-rose-700'
                  )}
                >
                  {isSubmittingTransaction
                    ? 'Enregistrement...'
                    : editingTransaction
                      ? 'Mettre à jour'
                      : 'Enregistrer la transaction'}
                </button>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Transaction Confirmation Modal */}
      <AnimatePresence>
        {transactionToDelete && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setTransactionToDelete(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-tx-title"
              className="relative bg-white w-full max-w-sm rounded-2xl shadow-2xl p-6 space-y-4"
            >
              <div className="space-y-1.5">
                <h2 id="delete-tx-title" className="text-lg font-bold text-slate-900">
                  Supprimer cette transaction ?
                </h2>
                <p className="text-sm text-slate-600">
                  «{' '}
                  <span className="font-semibold text-slate-900">
                    {transactionToDelete.description}
                  </span>{' '}
                  » ({formatCurrency(transactionToDelete.amount)}) sera définitivement retirée de
                  votre cahier de caisse.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setTransactionToDelete(null)}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteTransaction}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                >
                  Supprimer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Delete Category Confirmation Modal */}
      <AnimatePresence>
        {categoryToDelete && (
          <div className="fixed inset-0 z-[70] flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCategoryToDelete(null)}
              className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
            />
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              role="dialog"
              aria-modal="true"
              aria-labelledby="delete-cat-title"
              className="relative bg-white w-full max-w-sm rounded-2xl shadow-2xl p-6 space-y-4"
            >
              <div className="space-y-1.5">
                <h2 id="delete-cat-title" className="text-lg font-bold text-slate-900">
                  Supprimer cette catégorie ?
                </h2>
                <p className="text-sm text-slate-600">
                  La catégorie «{' '}
                  <span className="font-semibold text-slate-900">{categoryToDelete.name}</span> »
                  sera supprimée de la liste. Les transactions existantes conserveront leur libellé
                  historique.
                </p>
              </div>
              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setCategoryToDelete(null)}
                  className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={confirmDeleteCategory}
                  className="px-4 py-2 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
                >
                  Supprimer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
