import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  Wallet,
  ArrowLeft,
  Mail,
  Lock,
  Store,
  Eye,
  EyeOff,
  AlertCircle,
  AlertTriangle,
  Loader2,
  Play,
} from 'lucide-react';
import {
  AuthMode,
  signInWithEmail,
  signUpWithEmail,
  signInWithGoogle,
} from '../services/authService';
import { isFirebaseConfigured, missingFirebaseEnvVars } from '../lib/firebase';
import { cn } from '../lib/utils';

interface AuthPageProps {
  initialMode?: AuthMode;
  onBackToLanding: () => void;
  onAuthSuccess: () => void;
  onStartDemo: () => void;
}

export default function AuthPage({
  initialMode = 'login',
  onBackToLanding,
  onAuthSuccess,
  onStartDemo,
}: AuthPageProps) {
  const [mode, setMode] = useState<AuthMode>(initialMode);
  const [shopName, setShopName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleModeSwitch = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!isFirebaseConfigured) {
      setError(
        'Configuration Firebase manquante : renseignez les variables VITE_FIREBASE_* dans votre fichier .env ou dans les variables d’environnement AI Studio.'
      );
      return;
    }

    setIsLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        await signUpWithEmail({ email, password, shopName });
      }
      onAuthSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Une erreur est survenue lors de l’authentification.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);

    if (!isFirebaseConfigured) {
      setError(
        'Configuration Firebase manquante : renseignez les variables VITE_FIREBASE_* dans votre fichier .env ou dans les variables d’environnement AI Studio.'
      );
      return;
    }

    setIsGoogleLoading(true);
    try {
      await signInWithGoogle();
      onAuthSuccess();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Impossible de finaliser la connexion Google.'
      );
    } finally {
      setIsGoogleLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col">
      {/* Top Bar minimaliste */}
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackToLanding}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap cursor-pointer"
          >
            <span className="bg-sky-500 p-1.5 rounded-lg inline-flex items-center justify-center">
              <Wallet className="w-5 h-5 text-white" />
            </span>
            <span>Cahier de Caisse</span>
          </button>

          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-slate-900 transition-colors whitespace-nowrap cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Retour à l’accueil</span>
          </button>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 sm:px-6 lg:px-8 py-12">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          {/* Colonne gauche informative */}
          <div className="lg:col-span-5 space-y-6">
            <h1
              className="text-3xl font-bold tracking-tight text-slate-900"
              style={{ textWrap: 'balance' }}
            >
              {mode === 'login'
                ? 'Accédez à votre cahier de caisse.'
                : 'Ouvrez votre espace de caisse sécurisé.'}
            </h1>
            <p className="text-slate-600 leading-relaxed">
              Connectez-vous avec votre compte Firebase pour retrouver votre caisse, ou
              testez l’interface hors-ligne grâce au mode démo local.
            </p>

            <div className="pt-4 border-t border-slate-200 space-y-3 text-sm text-slate-600">
              <div>Authentification réelle via Firebase (Email ou Google)</div>
              <div>Vérification d’e-mail requise pour l’accès sécurisé Firestore</div>
              <div>Mode Démo local indépendant pour essais sans compte</div>
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={onStartDemo}
                className="w-full sm:w-auto px-5 py-2.5 bg-white hover:bg-slate-100 text-slate-800 font-semibold rounded-xl border border-slate-200 transition-colors inline-flex items-center justify-center gap-2 text-sm cursor-pointer"
              >
                <Play className="w-4 h-4 text-sky-500" />
                <span>Mode Démo (données locales)</span>
              </button>
            </div>
          </div>

          {/* Colonne droite : carte formulaire */}
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2 }}
            className="lg:col-span-7 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 shadow-sm"
          >
            {!isFirebaseConfigured && (
              <div
                role="status"
                className="mb-6 p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm space-y-2"
              >
                <div className="flex items-start gap-2.5 font-semibold">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>Configuration Firebase requise pour la connexion</span>
                </div>
                <p className="text-xs text-amber-800 leading-relaxed">
                  Les variables d’environnement Firebase sont absentes ({missingFirebaseEnvVars.join(', ')}).
                  Ajoutez-les dans votre fichier <code className="font-mono">.env</code> ou dans
                  les variables d’environnement AI Studio pour activer l’authentification. Vous
                  pouvez toutefois utiliser le bouton <strong>Mode Démo (données locales)</strong>.
                </p>
              </div>
            )}

            {/* Sélecteur Connexion / Inscription */}
            <div className="flex p-1 bg-slate-100 rounded-xl mb-6">
              <button
                type="button"
                onClick={() => handleModeSwitch('login')}
                className={cn(
                  'flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer',
                  mode === 'login'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Connexion
              </button>
              <button
                type="button"
                onClick={() => handleModeSwitch('register')}
                className={cn(
                  'flex-1 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer',
                  mode === 'register'
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                )}
              >
                Inscription
              </button>
            </div>

            {error && (
              <div
                role="alert"
                className="mb-5 p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm flex items-start gap-2.5"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <span>{error}</span>
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              {mode === 'register' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="auth-shop"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Nom ou boutique (optionnel)
                  </label>
                  <div className="relative">
                    <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      id="auth-shop"
                      type="text"
                      placeholder="Ex : Boutique Horizon"
                      value={shopName}
                      onChange={e => setShopName(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                    />
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-email"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Adresse e-mail
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-email"
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="nom@entreprise.com"
                    value={email}
                    onChange={e => setEmail(e.target.value)}
                    className="w-full pl-10 pr-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="auth-password"
                  className="block text-xs font-semibold text-slate-600"
                >
                  Mot de passe
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={
                      mode === 'login' ? 'current-password' : 'new-password'
                    }
                    placeholder="Minimum 6 caractères"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="w-full pl-10 pr-11 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500 transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword
                        ? 'Masquer le mot de passe'
                        : 'Afficher le mot de passe'
                    }
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || isGoogleLoading}
                className="w-full py-3 bg-sky-500 hover:bg-sky-600 disabled:opacity-60 text-white font-semibold rounded-xl transition-colors flex items-center justify-center gap-2 shadow-sm cursor-pointer"
              >
                {isLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                <span>
                  {mode === 'login'
                    ? isLoading
                      ? 'Connexion en cours...'
                      : 'Se connecter'
                    : isLoading
                    ? 'Création du compte...'
                    : 'Créer mon compte'}
                </span>
              </button>
            </form>

            <div className="relative my-6">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-slate-200" />
              </div>
              <div className="relative flex justify-center text-xs">
                <span className="bg-white px-3 text-slate-400">ou</span>
              </div>
            </div>

            <div className="space-y-3">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={isLoading || isGoogleLoading}
                className="w-full py-2.5 px-4 bg-white hover:bg-slate-50 disabled:opacity-60 text-slate-700 font-semibold rounded-xl border border-slate-200 transition-colors flex items-center justify-center gap-2.5 text-sm cursor-pointer"
              >
                {isGoogleLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                )}
                <span>Continuer avec Google</span>
              </button>
            </div>
          </motion.div>
        </div>
      </main>
    </div>
  );
}
