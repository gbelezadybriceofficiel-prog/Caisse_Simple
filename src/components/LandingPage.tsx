import React from 'react';
import { motion } from 'motion/react';
import {
  Wallet,
  ArrowRight,
  TrendingUp,
  TrendingDown,
  Printer,
  History,
  ShieldCheck,
  Store,
  Briefcase,
  Users,
  WifiOff,
} from 'lucide-react';
import { formatCurrency } from '../lib/utils';
import { AuthMode } from '../services/authService';
import { PWAInstallButton } from './PWAInstallButton';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

interface LandingPageProps {
  onOpenAuth: (mode: AuthMode) => void;
  onStartDemo: () => void;
}

const PREVIEW_OPERATIONS = [
  {
    id: '1',
    date: 'Aujourd’hui',
    label: 'Ventes comptoir matinée',
    category: 'Ventes',
    type: 'income' as const,
    amount: 145000,
  },
  {
    id: '2',
    date: 'Hier',
    label: 'Réapprovisionnement emballages',
    category: 'Achats & Stock',
    type: 'expense' as const,
    amount: 28500,
  },
  {
    id: '3',
    date: 'Il y a 2 j',
    label: 'Prestation conseil client',
    category: 'Prestations',
    type: 'income' as const,
    amount: 85000,
  },
  {
    id: '4',
    date: 'Il y a 4 j',
    label: 'Livraison courses & transport',
    category: 'Transport & Livraison',
    type: 'expense' as const,
    amount: 16000,
  },
];

export default function LandingPage({ onOpenAuth, onStartDemo }: LandingPageProps) {
  const isOnline = useOnlineStatus();

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 font-sans">
      {/* Top Bar — 3 zones strictes */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <button
            type="button"
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            className="flex items-center gap-2.5 text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded-lg"
          >
            <span className="bg-sky-500 p-1.5 rounded-lg inline-flex items-center justify-center">
              <Wallet className="w-5 h-5 text-white" />
            </span>
            <span>Cahier de Caisse</span>
          </button>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a
              href="#fonctionnalites"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Fonctionnalités
            </a>
            <a
              href="#usages"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cas d’usage
            </a>
            <a
              href="#securite"
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Sécurité
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-900 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Connexion
            </button>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallButton />
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white text-sm font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
            >
              Créer un compte
            </button>
          </div>
        </div>
        {!isOnline && (
          <div
            role="status"
            className="border-t border-amber-200 bg-amber-50 text-amber-900 text-xs font-medium"
          >
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-1.5 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <WifiOff className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                <span>Hors ligne — travail local actif</span>
              </div>
              <button
                type="button"
                onClick={onStartDemo}
                className="font-semibold text-amber-900 underline underline-offset-2 hover:text-amber-950 cursor-pointer"
              >
                Ouvrir le cahier local
              </button>
            </div>
          </div>
        )}
      </header>

      <main>
        {/* Hero Section */}
        <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-12 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.25 }}
              className="lg:col-span-6 space-y-6"
            >
              <p className="text-xs font-medium text-slate-500">
                Trésorerie en FCFA (XOF) <span aria-hidden="true">·</span> Suivi quotidien{' '}
                <span aria-hidden="true">·</span> Export PDF A4
              </p>

              <h1
                className="font-bold tracking-tight text-slate-900 leading-[1.1]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.35rem)', textWrap: 'balance' }}
              >
                Tenez votre cahier de caisse avec clarté, chaque jour.
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                Enregistrez vos recettes et vos dépenses en quelques secondes, suivez votre
                solde réel en FCFA et éditez vos rapports d’impression sans tableur complexe.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={onStartDemo}
                  className="px-6 py-3 bg-sky-500 hover:bg-sky-600 text-white font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 shadow-sm whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2"
                >
                  <span>Essayer le tableau de bord</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onOpenAuth('login')}
                  className="px-6 py-3 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-xl border border-slate-200 transition-colors inline-flex items-center justify-center whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
                >
                  Se connecter
                </button>
              </div>
            </motion.div>

            {/* Aperçu visuel fidèle du Cahier de Caisse */}
            <motion.div
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.05 }}
              className="lg:col-span-6"
            >
              <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between bg-slate-50/70">
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      Aperçu du journal de caisse
                    </div>
                    <div className="text-xs text-slate-500">
                      Solde et mouvements en temps réel
                    </div>
                  </div>
                  <span className="text-xs font-medium text-sky-600">Devise XOF</span>
                </div>

                <div className="p-6 space-y-6">
                  {/* KPI strip */}
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                      <div className="text-xs font-medium text-slate-500">Solde Actuel</div>
                      <div className="mt-1 text-lg font-bold text-slate-900 tabular-nums">
                        {formatCurrency(240500)}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-emerald-50/60 border border-emerald-200">
                      <div className="text-xs font-medium text-emerald-700 flex items-center gap-1">
                        <TrendingUp className="w-3.5 h-3.5" />
                        <span>Recettes</span>
                      </div>
                      <div className="mt-1 text-lg font-bold text-emerald-600 tabular-nums">
                        {formatCurrency(440000)}
                      </div>
                    </div>
                    <div className="p-4 rounded-xl bg-rose-50/60 border border-rose-200">
                      <div className="text-xs font-medium text-rose-700 flex items-center gap-1">
                        <TrendingDown className="w-3.5 h-3.5" />
                        <span>Dépenses</span>
                      </div>
                      <div className="mt-1 text-lg font-bold text-rose-600 tabular-nums">
                        {formatCurrency(199500)}
                      </div>
                    </div>
                  </div>

                  {/* Mini ledger table */}
                  <div className="divide-y divide-slate-100 border-t border-slate-100">
                    {PREVIEW_OPERATIONS.map(op => (
                      <div
                        key={op.id}
                        className="py-3 flex items-center justify-between gap-4 text-sm"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-slate-900 truncate">
                            {op.label}
                          </div>
                          <div className="text-xs text-slate-500">
                            {op.date} <span aria-hidden="true">·</span> {op.category}
                          </div>
                        </div>
                        <div
                          className={`font-semibold whitespace-nowrap tabular-nums ${
                            op.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                          }`}
                        >
                          {op.type === 'income' ? '+' : '-'} {formatCurrency(op.amount)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* Section Fonctionnalités — Bento asymétrique */}
        <section
          id="fonctionnalites"
          className="border-t border-slate-200 bg-white py-16 lg:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
            <div className="max-w-2xl mb-12">
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                Tout ce dont une caisse quotidienne a besoin, sans superflu.
              </h2>
              <p className="mt-3 text-slate-600 text-base leading-relaxed">
                Chaque module répond à un besoin concret de suivi, de classement et de
                justificatif comptable.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
              <div className="md:col-span-7 p-6 sm:p-8 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-mono font-medium text-sky-600">01. SAISIE & CATÉGORIES</div>
                  <h3 className="text-xl font-bold text-slate-900">
                    Recettes, dépenses et catégories personnalisables
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Ajoutez, modifiez ou supprimez vos mouvements en quelques secondes, classez-les
                    par catégorie et renommez vos rubriques avec mise à jour automatique.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 pt-2 border-t border-slate-200">
                  <span>Recherche description & catégorie</span>
                  <span aria-hidden="true">·</span>
                  <span>Filtre Recettes / Dépenses</span>
                  <span aria-hidden="true">·</span>
                  <span>Vue par catégorie</span>
                </div>
              </div>

              <div className="md:col-span-5 p-6 sm:p-8 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-mono font-medium text-sky-600">02. VISUALISATION</div>
                  <h3 className="text-xl font-bold text-slate-900">
                    Courbe 30 jours & répartition par catégorie
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Repérez vos pics d’encaissement sur 30 jours et analysez la part (%) de
                    chaque catégorie en XOF sur votre trésorerie.
                  </p>
                </div>
                <div className="flex items-center gap-4 text-xs font-medium">
                  <span className="text-emerald-600">Recettes</span>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <span className="text-rose-600">Dépenses</span>
                  <span className="text-slate-300" aria-hidden="true">/</span>
                  <span className="text-sky-600">Répartition (%)</span>
                </div>
              </div>

              <div className="md:col-span-5 p-6 sm:p-8 rounded-2xl bg-white border border-slate-200 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-mono font-medium text-sky-600">03. HISTORIQUE</div>
                  <h3 className="text-xl font-bold text-slate-900">
                    Consultation par plage de dates
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Sélectionnez une date de début et une date de fin pour contrôler la
                    caisse d’une semaine, d’un mois ou d’un exercice précis.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600">
                  <History className="w-4 h-4 text-sky-500" />
                  <span>Calcul automatique du solde de période</span>
                </div>
              </div>

              <div className="md:col-span-7 p-6 sm:p-8 rounded-2xl bg-slate-50 border border-slate-200 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <div className="text-xs font-mono font-medium text-sky-600">04. RAPPORTS</div>
                  <h3 className="text-xl font-bold text-slate-900">
                    Impression A4, PDF récapitulatif et export CSV Excel
                  </h3>
                  <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                    Générez un relevé complet incluant les cartes de synthèse, le récapitulatif
                    par catégorie et le détail des opérations en PDF A4 ou CSV UTF-8.
                  </p>
                </div>
                <div className="inline-flex items-center gap-2 text-xs font-medium text-slate-600 pt-2 border-t border-slate-200">
                  <Printer className="w-4 h-4 text-sky-500" />
                  <span>Impression papier, PDF paginé & export CSV Excel</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section Cas d'usage & Sécurité */}
        <section
          id="usages"
          className="border-t border-slate-200 bg-slate-50 py-16 lg:py-20"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
            <div className="lg:col-span-7 space-y-6">
              <div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
                  Pensé pour la gestion de terrain
                </h2>
                <p className="mt-2 text-slate-600">
                  Un outil lisible sur ordinateur comme sur mobile pour suivre l’argent qui
                  entre et sort au quotidien.
                </p>
              </div>

              <div className="divide-y divide-slate-200 border-y border-slate-200 bg-white rounded-2xl px-6">
                <div className="py-5 flex items-start gap-4">
                  <Store className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-slate-900">Commerçants et boutiques</h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Clôturez votre caisse en fin de journée et vérifiez vos achats de stock
                      en un coup d’œil.
                    </p>
                  </div>
                </div>
                <div className="py-5 flex items-start gap-4">
                  <Briefcase className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-slate-900">Prestataires et indépendants</h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Suivez vos honoraires encaissés, frais de déplacement et charges fixes
                      avec export PDF client ou comptable.
                    </p>
                  </div>
                </div>
                <div className="py-5 flex items-start gap-4">
                  <Users className="w-5 h-5 text-sky-500 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-slate-900">Associations et trésoriers</h3>
                    <p className="text-sm text-slate-600 mt-1">
                      Tenez un relevé transparent des cotisations et des dépenses de bureau
                      prêt pour vos comptes rendus.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <div
              id="securite"
              className="lg:col-span-5 bg-white p-6 sm:p-8 rounded-2xl border border-slate-200 space-y-5"
            >
              <div className="inline-flex items-center justify-center p-2.5 rounded-xl bg-sky-50 text-sky-600">
                <ShieldCheck className="w-6 h-6" />
              </div>
              <h3 className="text-xl font-bold text-slate-900">
                Architecture isolée par compte utilisateur
              </h3>
              <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
                Les enregistrements sont structurés par identifiant utilisateur pour
                garantir que chaque boutique ou gestionnaire n’accède qu’à sa propre caisse.
              </p>
              <ul className="space-y-2.5 text-sm text-slate-600 pt-2 border-t border-slate-100">
                <li>Cloisonnement strict des écritures par compte</li>
                <li>Validation des montants, libellés et dates</li>
                <li>Mode Démo local disponible immédiatement sans inscription</li>
              </ul>
            </div>
          </div>
        </section>

        {/* CTA Final */}
        <section className="border-t border-slate-200 bg-white py-16">
          <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 text-center space-y-6">
            <h2
              className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 mx-auto"
              style={{ textWrap: 'balance' }}
            >
              Démarrez votre suivi de caisse dès maintenant
            </h2>
            <p className="text-slate-600 max-w-xl mx-auto">
              Testez immédiatement avec des écritures d’exemple en FCFA ou créez votre
              espace personnel.
            </p>
            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={onStartDemo}
                className="w-full sm:w-auto px-6 py-3 bg-sky-500 hover:bg-sky-600 text-white font-semibold rounded-xl transition-colors inline-flex items-center justify-center gap-2 shadow-sm whitespace-nowrap cursor-pointer"
              >
                <span>Essayer le tableau de bord</span>
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="w-full sm:w-auto px-6 py-3 bg-white hover:bg-slate-100 text-slate-700 font-semibold rounded-xl border border-slate-200 transition-colors whitespace-nowrap cursor-pointer"
              >
                Créer un compte
              </button>
            </div>
          </div>
        </section>
      </main>

      {/* Footer simple */}
      <footer className="border-t border-slate-200 bg-slate-50 py-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-slate-500">
          <div className="font-semibold text-slate-700">Cahier de Caisse</div>
          <div className="flex items-center gap-6">
            <a href="#fonctionnalites" className="hover:text-slate-900 transition-colors">
              Fonctionnalités
            </a>
            <a href="#usages" className="hover:text-slate-900 transition-colors">
              Cas d’usage
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-900 transition-colors cursor-pointer"
            >
              Connexion
            </button>
          </div>
          <div>Gestion de trésorerie en XOF</div>
        </div>
      </footer>
    </div>
  );
}
