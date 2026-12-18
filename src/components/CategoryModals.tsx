import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Tags,
  Edit2,
  Trash2,
  Check,
  X,
  Eye,
  AlertCircle,
  Download,
  FileSpreadsheet,
  User as UserIcon,
} from 'lucide-react';
import { CategoryItem, Transaction, TransactionType } from '../types';
import { cn, formatCurrency } from '../lib/utils';

interface CategoryManagerModalProps {
  isOpen: boolean;
  categories: CategoryItem[];
  transactions: Transaction[];
  onClose: () => void;
  onAddCategory: (name: string, type: TransactionType) => Promise<string | null>;
  onRenameCategory: (category: CategoryItem, nextName: string) => Promise<string | null>;
  onRequestDeleteCategory: (category: CategoryItem) => void;
  onViewCategoryTransactions: (categoryName: string) => void;
}

export function CategoryManagerModal({
  isOpen,
  categories,
  transactions,
  onClose,
  onAddCategory,
  onRenameCategory,
  onRequestDeleteCategory,
  onViewCategoryTransactions,
}: CategoryManagerModalProps) {
  const [newCatName, setNewCatName] = useState('');
  const [newCatType, setNewCatType] = useState<TransactionType>('expense');
  const [catError, setCatError] = useState<string | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const [editingCatId, setEditingCatId] = useState<string | null>(null);
  const [editingCatName, setEditingCatName] = useState('');

  React.useEffect(() => {
    if (!isOpen) {
      setEditingCatId(null);
      setEditingCatName('');
      setCatError(null);
    }
  }, [isOpen]);

  const incomeCategories = categories.filter((c) => c.type === 'income');
  const expenseCategories = categories.filter((c) => c.type === 'expense');

  const getCategoryStats = (name: string, type: TransactionType) => {
    const matching = transactions.filter((t) => t.category === name && t.type === type);
    const total = matching.reduce((acc, t) => acc + t.amount, 0);
    return { count: matching.length, total };
  };

  const handleSubmitAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isBusy) return;
    setCatError(null);
    setIsBusy(true);
    try {
      const err = await onAddCategory(newCatName, newCatType);
      if (err) {
        setCatError(err);
      } else {
        setNewCatName('');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const startRename = (cat: CategoryItem) => {
    setCatError(null);
    setEditingCatId(cat.id);
    setEditingCatName(cat.name);
  };

  const cancelRename = () => {
    setEditingCatId(null);
    setEditingCatName('');
    setCatError(null);
  };

  const confirmRename = async (cat: CategoryItem) => {
    if (isBusy) return;
    setCatError(null);
    setIsBusy(true);
    try {
      const err = await onRenameCategory(cat, editingCatName);
      if (err) {
        setCatError(err);
      } else {
        setEditingCatId(null);
        setEditingCatName('');
      }
    } finally {
      setIsBusy(false);
    }
  };

  const renderCategoryList = (title: string, items: CategoryItem[], accentClass: string) => (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between">
        <h3 className={cn('text-xs font-bold uppercase tracking-wider', accentClass)}>
          {title} ({items.length})
        </h3>
      </div>
      {items.length === 0 ? (
        <p className="text-xs text-slate-400 py-3">Aucune catégorie dans cette section.</p>
      ) : (
        <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl bg-white overflow-hidden">
          {items.map((cat) => {
            const stats = getCategoryStats(cat.name, cat.type);
            const isEditing = editingCatId === cat.id;

            return (
              <div
                key={cat.id}
                className="px-4 py-3 flex items-center justify-between gap-3 hover:bg-slate-50/70 transition-colors"
              >
                {isEditing ? (
                  <div className="flex-1 flex items-center gap-2">
                    <input
                      type="text"
                      value={editingCatName}
                      onChange={(e) => setEditingCatName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          confirmRename(cat);
                        } else if (e.key === 'Escape') {
                          cancelRename();
                        }
                      }}
                      autoFocus
                      maxLength={80}
                      className="flex-1 px-3 py-1.5 bg-slate-50 border border-sky-400 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                    />
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => confirmRename(cat)}
                      title="Valider le nouveau nom"
                      aria-label="Valider le nouveau nom"
                      className="p-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg transition-colors cursor-pointer disabled:opacity-60"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={cancelRename}
                      title="Annuler"
                      aria-label="Annuler le renommage"
                      className="p-1.5 bg-slate-100 hover:bg-slate-200 text-slate-600 rounded-lg transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onViewCategoryTransactions(cat.name)}
                      className="flex-1 text-left min-w-0 cursor-pointer group"
                    >
                      <div className="text-sm font-semibold text-slate-900 group-hover:text-sky-600 transition-colors truncate">
                        {cat.name}
                      </div>
                      <div className="text-xs text-slate-500 tabular-nums">
                        {stats.count} opération{stats.count > 1 ? 's' : ''}{' '}
                        <span aria-hidden="true">·</span> {formatCurrency(stats.total)}
                      </div>
                    </button>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewCategoryTransactions(cat.name)}
                        title="Voir les transactions de cette catégorie"
                        aria-label={`Voir les transactions de ${cat.name}`}
                        className="p-2 text-slate-500 hover:text-sky-600 hover:bg-sky-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Eye className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => startRename(cat)}
                        title="Renommer la catégorie"
                        aria-label={`Renommer ${cat.name}`}
                        className="p-2 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Edit2 className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteCategory(cat)}
                        title="Supprimer la catégorie"
                        aria-label={`Supprimer ${cat.name}`}
                        className="p-2 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="categories-modal-title"
            className="relative bg-white w-full max-w-2xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh]"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-sky-100 rounded-lg">
                  <Tags className="w-5 h-5 text-sky-600" />
                </div>
                <div>
                  <h2 id="categories-modal-title" className="text-xl font-bold text-slate-900">
                    Gestion des Catégories
                  </h2>
                  <p className="text-sm text-slate-500">
                    Ajoutez, renommez ou consultez les transactions par catégorie
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer la gestion des catégories"
                className="p-2 hover:bg-slate-200 rounded-full transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5 rotate-45 text-slate-500" />
              </button>
            </div>

            <form
              noValidate
              onSubmit={handleSubmitAdd}
              className="p-5 border-b border-slate-100 bg-white space-y-3"
            >
              {catError && (
                <div
                  role="alert"
                  className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                  <span>{catError}</span>
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  placeholder="Nouvelle catégorie (ex: Électricité, Consulting...)"
                  value={newCatName}
                  maxLength={80}
                  onChange={(e) => {
                    setCatError(null);
                    setNewCatName(e.target.value);
                  }}
                  className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                />
                <select
                  value={newCatType}
                  onChange={(e) => setNewCatType(e.target.value as TransactionType)}
                  aria-label="Type de catégorie"
                  className="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                >
                  <option value="income">Recette</option>
                  <option value="expense">Dépense</option>
                </select>
                <button
                  type="submit"
                  disabled={isBusy}
                  className="px-4 py-2.5 bg-sky-500 hover:bg-sky-600 disabled:opacity-60 text-white rounded-xl text-sm font-semibold transition-colors inline-flex items-center justify-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  <span>Ajouter</span>
                </button>
              </div>
            </form>

            <div className="flex-1 overflow-y-auto p-6 space-y-6 bg-slate-50/40">
              {renderCategoryList('Recettes', incomeCategories, 'text-emerald-700')}
              {renderCategoryList('Dépenses', expenseCategories, 'text-rose-700')}
            </div>

            <div className="px-6 py-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
              <span>Renommer une catégorie met automatiquement à jour vos transactions liées.</span>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-lg text-sm font-semibold transition-colors cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface CategoryTransactionsModalProps {
  categoryName: string | null;
  transactions: Transaction[];
  formatDate: (dateStr: string) => string;
  onClose: () => void;
  onEditTransaction: (transaction: Transaction) => void;
  onDeleteTransaction: (transaction: Transaction) => void;
  onExportCsv: (items: Transaction[], prefix: string) => void;
  onExportPdf: (items: Transaction[], title: string, subtitle: string, prefix: string) => void;
}

export function CategoryTransactionsModal({
  categoryName,
  transactions,
  formatDate,
  onClose,
  onEditTransaction,
  onDeleteTransaction,
  onExportCsv,
  onExportPdf,
}: CategoryTransactionsModalProps) {
  const income = transactions
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const expenses = transactions
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const net = income - expenses;

  return (
    <AnimatePresence>
      {categoryName && (
        <div className="fixed inset-0 z-[55] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            role="dialog"
            aria-modal="true"
            className="relative bg-white w-full max-w-3xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  Catégorie : {categoryName}
                </h2>
                <p className="text-sm text-slate-500">
                  {transactions.length} opération{transactions.length > 1 ? 's' : ''} enregistrée
                  {transactions.length > 1 ? 's' : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="p-2 hover:bg-slate-200 rounded-full transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5 rotate-45 text-slate-500" />
              </button>
            </div>

            <div className="px-6 py-4 border-b border-slate-100 grid grid-cols-1 sm:grid-cols-3 gap-3 bg-white">
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                <div className="text-xs font-semibold text-slate-500">Solde net</div>
                <div
                  className={cn(
                    'text-lg font-bold tabular-nums mt-0.5',
                    net >= 0 ? 'text-slate-900' : 'text-rose-600'
                  )}
                >
                  {formatCurrency(net)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                <div className="text-xs font-semibold text-emerald-700">Recettes</div>
                <div className="text-lg font-bold text-emerald-600 tabular-nums mt-0.5">
                  {formatCurrency(income)}
                </div>
              </div>
              <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200">
                <div className="text-xs font-semibold text-rose-700">Dépenses</div>
                <div className="text-lg font-bold text-rose-600 tabular-nums mt-0.5">
                  {formatCurrency(expenses)}
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 sticky top-0 z-10">
                  <tr>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Description
                    </th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                      Montant
                    </th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="px-6 py-3.5 text-sm text-slate-600 whitespace-nowrap">
                        {formatDate(t.date)}
                      </td>
                      <td className="px-6 py-3.5 text-sm font-medium text-slate-900">
                        {t.description}
                      </td>
                      <td
                        className={cn(
                          'px-6 py-3.5 text-sm font-bold text-right whitespace-nowrap tabular-nums',
                          t.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                        )}
                      >
                        {t.type === 'income' ? '+' : '-'} {formatCurrency(t.amount)}
                      </td>
                      <td className="px-6 py-3.5 text-right">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTransaction(t)}
                            title="Modifier"
                            className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(t)}
                            title="Supprimer"
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-6 py-10 text-center text-slate-500 text-sm">
                        Aucune transaction enregistrée dans cette catégorie.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-5 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => onExportCsv(transactions, `categorie-${categoryName}`)}
                className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                <span>CSV</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  onExportPdf(
                    transactions,
                    `Catégorie — ${categoryName}`,
                    `Détail des opérations pour « ${categoryName} »`,
                    `categorie-${categoryName}`
                  )
                }
                className="px-3.5 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>PDF</span>
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-lg text-sm font-semibold cursor-pointer"
              >
                Fermer
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

interface UserProfileModalProps {
  isOpen: boolean;
  currentName: string;
  isFirebaseAccount: boolean;
  firebaseEmail?: string | null;
  onClose: () => void;
  onSaveLocalName: (nextName: string) => void;
}

export function UserProfileModal({
  isOpen,
  currentName,
  isFirebaseAccount,
  firebaseEmail,
  onClose,
  onSaveLocalName,
}: UserProfileModalProps) {
  const [draftName, setDraftName] = useState(currentName);

  React.useEffect(() => {
    if (isOpen) {
      setDraftName(currentName);
    }
  }, [isOpen, currentName]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveLocalName(draftName);
    onClose();
  };

  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-[65] flex items-center justify-center p-4">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 12 }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="user-profile-title"
            className="relative bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden"
          >
            <div className="p-6 border-b border-slate-100 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="p-2 bg-emerald-50 text-emerald-600 rounded-lg">
                  <UserIcon className="w-5 h-5" />
                </div>
                <h2 id="user-profile-title" className="text-lg font-bold text-slate-900">
                  Profil utilisateur
                </h2>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer"
                className="p-2 hover:bg-slate-100 rounded-full transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5 rotate-45 text-slate-500" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-6 space-y-4">
              {isFirebaseAccount ? (
                <div className="space-y-3 text-sm text-slate-600">
                  <p>
                    Vous êtes connecté via votre compte Firebase{' '}
                    <strong className="text-slate-900">{currentName}</strong>
                    {firebaseEmail && firebaseEmail !== currentName ? ` (${firebaseEmail})` : ''}.
                  </p>
                  <p className="text-xs text-slate-500">
                    Le nom affiché provient automatiquement de votre profil Firebase (
                    <code>displayName</code> ou <code>email</code>).
                  </p>
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-lg text-sm font-semibold cursor-pointer"
                    >
                      Fermer
                    </button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <label
                      htmlFor="local-user-name"
                      className="text-xs font-semibold text-slate-500 uppercase"
                    >
                      Nom affiché dans l’application
                    </label>
                    <input
                      id="local-user-name"
                      type="text"
                      value={draftName}
                      maxLength={80}
                      onChange={(e) => setDraftName(e.target.value)}
                      placeholder="Ex: Brice, Boutique Horizon..."
                      className="w-full px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20 focus:border-sky-500"
                    />
                    <p className="text-xs text-slate-500">
                      Enregistré localement dans ce navigateur (clé <code>cahier_de_caisse_user</code>)
                      et repris dans l’en-tête ainsi que sur vos rapports PDF.
                    </p>
                  </div>

                  <div className="flex items-center justify-end gap-2.5 pt-2">
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-4 py-2 bg-white border border-slate-200 text-slate-700 hover:bg-slate-100 rounded-lg text-sm font-semibold cursor-pointer"
                    >
                      Annuler
                    </button>
                    <button
                      type="submit"
                      className="px-4 py-2 bg-sky-500 hover:bg-sky-600 text-white rounded-lg text-sm font-semibold cursor-pointer"
                    >
                      Enregistrer le nom
                    </button>
                  </div>
                </>
              )}
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
