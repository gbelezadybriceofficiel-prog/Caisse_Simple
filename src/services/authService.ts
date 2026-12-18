import { format, subDays } from 'date-fns';
import { FirebaseError } from 'firebase/app';
import {
  User,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  updateProfile,
  sendEmailVerification,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import { CATEGORIES, CategoryItem, Transaction } from '../types';
import { auth, googleProvider, isFirebaseConfigured } from '../lib/firebase';

export type AppView = 'landing' | 'auth' | 'app';
export type AuthMode = 'login' | 'register';

export const TRANSACTIONS_STORAGE_KEY = 'cahier_de_caisse_transactions';
export const CATEGORIES_STORAGE_KEY = 'cahier_de_caisse_categories';
export const USER_NAME_STORAGE_KEY = 'cahier_de_caisse_user';
const DEMO_MODE_STORAGE_KEY = 'cahier_de_caisse_demo_mode';

export const DEFAULT_LOCAL_USER_NAME = 'Utilisateur';

export function createDefaultCategories(): CategoryItem[] {
  const incomeItems: CategoryItem[] = CATEGORIES.income.map((name, idx) => ({
    id: `cat-income-${idx + 1}`,
    name,
    type: 'income',
  }));
  const expenseItems: CategoryItem[] = CATEGORIES.expense.map((name, idx) => ({
    id: `cat-expense-${idx + 1}`,
    name,
    type: 'expense',
  }));
  return [...incomeItems, ...expenseItems];
}

export function createDemoTransactions(): Transaction[] {
  const today = new Date();
  const day = (offset: number) => format(subDays(today, offset), 'yyyy-MM-dd');

  return [
    {
      id: 'demo-tx-1',
      date: day(0),
      description: 'Ventes comptoir matinée',
      amount: 145000,
      type: 'income',
      category: 'Ventes',
    },
    {
      id: 'demo-tx-2',
      date: day(1),
      description: 'Réapprovisionnement emballages',
      amount: 28500,
      type: 'expense',
      category: 'Achats & Stock',
    },
    {
      id: 'demo-tx-3',
      date: day(2),
      description: 'Prestation conseil client',
      amount: 85000,
      type: 'income',
      category: 'Prestations',
    },
    {
      id: 'demo-tx-4',
      date: day(4),
      description: 'Livraison courses & transport',
      amount: 16000,
      type: 'expense',
      category: 'Transport & Livraison',
    },
    {
      id: 'demo-tx-5',
      date: day(7),
      description: 'Facture encaissée — Commande #104',
      amount: 210000,
      type: 'income',
      category: 'Factures encaissées',
    },
    {
      id: 'demo-tx-6',
      date: day(10),
      description: 'Loyer local commercial',
      amount: 120000,
      type: 'expense',
      category: 'Loyer & Charges',
    },
    {
      id: 'demo-tx-7',
      date: day(14),
      description: 'Campagne promotionnelle locale',
      amount: 35000,
      type: 'expense',
      category: 'Marketing',
    },
  ];
}

export function loadLocalUserName(): string {
  try {
    const saved = localStorage.getItem(USER_NAME_STORAGE_KEY);
    const trimmed = saved?.trim();
    return trimmed && trimmed.length > 0 ? trimmed : DEFAULT_LOCAL_USER_NAME;
  } catch {
    return DEFAULT_LOCAL_USER_NAME;
  }
}

export function saveLocalUserName(name: string): { ok: boolean; value: string } {
  const cleaned = name.trim().slice(0, 80) || DEFAULT_LOCAL_USER_NAME;
  try {
    localStorage.setItem(USER_NAME_STORAGE_KEY, cleaned);
    return { ok: true, value: cleaned };
  } catch {
    return { ok: false, value: cleaned };
  }
}

export function seedDemoDataIfEmpty(): void {
  try {
    const existingTx = localStorage.getItem(TRANSACTIONS_STORAGE_KEY);
    if (existingTx === null) {
      localStorage.setItem(
        TRANSACTIONS_STORAGE_KEY,
        JSON.stringify(createDemoTransactions())
      );
    }
  } catch (error) {
    console.error('Impossible de préparer les transactions de démonstration :', error);
  }

  try {
    const existingCats = localStorage.getItem(CATEGORIES_STORAGE_KEY);
    if (existingCats === null) {
      localStorage.setItem(
        CATEGORIES_STORAGE_KEY,
        JSON.stringify(createDefaultCategories())
      );
    }
  } catch (error) {
    console.error('Impossible de préparer les catégories par défaut :', error);
  }
}

export function isDemoModeActive(): boolean {
  try {
    return localStorage.getItem(DEMO_MODE_STORAGE_KEY) === 'true';
  } catch {
    return false;
  }
}

export function enterDemoMode(): void {
  seedDemoDataIfEmpty();
  try {
    localStorage.setItem(DEMO_MODE_STORAGE_KEY, 'true');
  } catch (error) {
    console.warn('Impossible d’enregistrer le mode démo dans localStorage :', error);
  }
}

export function exitDemoMode(): void {
  try {
    localStorage.removeItem(DEMO_MODE_STORAGE_KEY);
  } catch (error) {
    console.warn('Impossible de réinitialiser le mode démo dans localStorage :', error);
  }
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function mapFirebaseAuthError(error: unknown): string {
  if (error instanceof FirebaseError) {
    switch (error.code) {
      case 'auth/invalid-credential':
      case 'auth/user-not-found':
      case 'auth/wrong-password':
        return 'Adresse e-mail ou mot de passe incorrect.';
      case 'auth/invalid-email':
        return 'Le format de l’adresse e-mail est invalide.';
      case 'auth/email-already-in-use':
        return 'Cette adresse e-mail est déjà utilisée par un autre compte.';
      case 'auth/weak-password':
        return 'Le mot de passe est trop faible (6 caractères minimum).';
      case 'auth/user-disabled':
        return 'Ce compte utilisateur a été désactivé.';
      case 'auth/popup-closed-by-user':
        return 'La fenêtre de connexion Google a été fermée avant la fin.';
      case 'auth/cancelled-popup-request':
        return 'Une autre fenêtre de connexion est déjà ouverte.';
      case 'auth/popup-blocked':
        return 'La fenêtre pop-up a été bloquée par le navigateur. Autorisez les fenêtres pop-up pour continuer.';
      case 'auth/unauthorized-domain':
        return 'Ce domaine n’est pas encore autorisé dans votre console Firebase (Authentication → Settings → Authorized domains).';
      case 'auth/operation-not-allowed':
        return 'Cette méthode de connexion n’est pas activée dans votre console Firebase.';
      case 'auth/too-many-requests':
        return 'Trop de tentatives effectuées. Veuillez patienter quelques instants avant de réessayer.';
      case 'auth/network-request-failed':
        return 'Erreur réseau. Vérifiez votre connexion internet et réessayez.';
      case 'auth/invalid-api-key':
        return 'La clé API Firebase configurée est invalide.';
      default:
        return `Erreur Firebase (${error.code}) : ${error.message}`;
    }
  }

  if (error instanceof Error) {
    return error.message;
  }

  return 'Une erreur inattendue est survenue lors de l’authentification.';
}

function assertFirebaseAuthReady() {
  if (!isFirebaseConfigured || !auth) {
    throw new Error(
      'Firebase Authentication n’est pas configuré. Renseignez les variables VITE_FIREBASE_* dans votre fichier .env ou dans la configuration AI Studio.'
    );
  }
  return auth;
}

export async function signInWithEmail(
  email: string,
  password: string
): Promise<User> {
  const normalizedEmail = email.trim();
  if (!isValidEmail(normalizedEmail)) {
    throw new Error('Veuillez saisir une adresse e-mail valide.');
  }
  if (!password) {
    throw new Error('Veuillez saisir votre mot de passe.');
  }

  const firebaseAuth = assertFirebaseAuthReady();
  try {
    const credential = await signInWithEmailAndPassword(
      firebaseAuth,
      normalizedEmail,
      password
    );
    exitDemoMode();
    return credential.user;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function signUpWithEmail(params: {
  email: string;
  password: string;
  shopName: string;
}): Promise<User> {
  const normalizedEmail = params.email.trim();
  const trimmedShop = params.shopName.trim();

  if (trimmedShop && trimmedShop.length < 2) {
    throw new Error('Le nom de votre boutique doit contenir au moins 2 caractères.');
  }
  if (!isValidEmail(normalizedEmail)) {
    throw new Error('Veuillez saisir une adresse e-mail valide.');
  }
  if (params.password.length < 6) {
    throw new Error('Le mot de passe doit contenir au moins 6 caractères.');
  }

  const firebaseAuth = assertFirebaseAuthReady();
  try {
    const credential = await createUserWithEmailAndPassword(
      firebaseAuth,
      normalizedEmail,
      params.password
    );

    if (trimmedShop) {
      await updateProfile(credential.user, { displayName: trimmedShop });
    }

    await sendEmailVerification(credential.user);
    exitDemoMode();
    return credential.user;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function signInWithGoogle(): Promise<User> {
  const firebaseAuth = assertFirebaseAuthReady();
  if (!googleProvider) {
    throw new Error('Le fournisseur GoogleAuthProvider n’est pas initialisé.');
  }

  try {
    const credential = await signInWithPopup(firebaseAuth, googleProvider);
    exitDemoMode();
    return credential.user;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function resendVerificationEmail(user: User): Promise<void> {
  try {
    await sendEmailVerification(user);
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function reloadFirebaseUser(user: User): Promise<User> {
  try {
    await user.reload();
    const refreshed = auth?.currentUser ?? user;
    if (refreshed.emailVerified) {
      await refreshed.getIdToken(true);
    }
    return refreshed;
  } catch (error) {
    throw new Error(mapFirebaseAuthError(error));
  }
}

export async function signOutAll(): Promise<void> {
  exitDemoMode();
  if (auth && auth.currentUser) {
    await firebaseSignOut(auth);
  }
}
