import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  Printer,
  Download,
  FileText,
  FileSpreadsheet,
  AlertCircle,
} from 'lucide-react';
import { format } from 'date-fns';
import { Transaction } from '../types';
import { CategorySummaryRow } from '../lib/export';
import { cn, formatCurrency } from '../lib/utils';

interface ReportPrintModalProps {
  isOpen: boolean;
  scope: 'all' | 'filtered' | 'month' | 'custom';
  scopeLabel: string;
  dateRange: { start: string; end: string };
  userName: string;
  transactions: Transaction[];
  categorySummary: CategorySummaryRow[];
  stats: { income: number; expenses: number; balance: number };
  printNotice: string | null;
  formatDateSlash: (dateStr: string) => string;
  onChangeScope: (next: 'all' | 'filtered' | 'month' | 'custom') => void;
  onChangeDateRange: (next: { start: string; end: string }) => void;
  onDownloadCsv: () => void;
  onDownloadPdf: () => void;
  onPrint: () => void;
  onClose: () => void;
}

export function ReportPrintModal({
  isOpen,
  scope,
  scopeLabel,
  dateRange,
  userName,
  transactions,
  categorySummary,
  stats,
  printNotice,
  formatDateSlash,
  onChangeScope,
  onChangeDateRange,
  onDownloadCsv,
  onDownloadPdf,
  onPrint,
  onClose,
}: ReportPrintModalProps) {
  return (
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 print-modal-wrapper">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm print-backdrop"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 20 }}
            className="relative bg-white w-full max-w-4xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[90vh] printable-area"
          >
            <div className="p-6 border-b border-slate-100 flex flex-wrap items-center justify-between gap-4 bg-slate-50 no-print">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-sky-100 rounded-lg">
                  <FileText className="w-5 h-5 text-sky-600" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Rapports & Export</h2>
                  <p className="text-sm text-slate-500">
                    Aperçu avant impression et exports PDF / CSV
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l'aperçu"
                className="p-2 hover:bg-slate-200 rounded-full transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5 rotate-45 text-slate-500" />
              </button>
            </div>

            <div className="px-6 py-4 border-b border-slate-100 bg-white flex flex-wrap items-center justify-between gap-4 no-print">
              <div className="flex flex-wrap p-1 bg-slate-100 rounded-xl gap-1">
                {[
                  { id: 'all', label: 'Tout' },
                  { id: 'filtered', label: 'Filtre actuel' },
                  { id: 'month', label: 'Ce mois' },
                  { id: 'custom', label: 'Période' },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => onChangeScope(tab.id as typeof scope)}
                    className={cn(
                      'px-3 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer',
                      scope === tab.id
                        ? 'bg-white text-sky-600 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    )}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              {scope === 'custom' && (
                <div className="flex items-center gap-2 text-sm">
                  <input
                    type="date"
                    value={dateRange.start}
                    onChange={(e) => onChangeDateRange({ ...dateRange, start: e.target.value })}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                  <span className="text-slate-400">au</span>
                  <input
                    type="date"
                    value={dateRange.end}
                    onChange={(e) => onChangeDateRange({ ...dateRange, end: e.target.value })}
                    className="px-3 py-1.5 bg-slate-50 border border-slate-200 rounded-lg text-xs focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
              )}
            </div>

            <div className="flex-1 overflow-y-auto p-6 sm:p-8 space-y-6 printable-scroll">
              <div className="border-b-2 border-slate-900 pb-4 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
                <div>
                  <h1 className="text-2xl font-bold text-slate-900">
                    Cahier de Caisse — Rapport
                  </h1>
                  <p className="text-sm text-slate-600 mt-1">{scopeLabel}</p>
                </div>
                <div className="text-xs text-slate-500 sm:text-right space-y-0.5">
                  <div>Utilisateur : {userName}</div>
                  <div>Édité le {format(new Date(), 'dd/MM/yyyy à HH:mm')}</div>
                  <div>{transactions.length} transaction(s)</div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
                  <div className="text-[11px] font-bold text-slate-500 uppercase tracking-wider">
                    Solde Période
                  </div>
                  <div className="text-xl font-bold text-slate-900 mt-1 tabular-nums">
                    {formatCurrency(stats.balance)}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
                  <div className="text-[11px] font-bold text-emerald-700 uppercase tracking-wider">
                    Total Recettes
                  </div>
                  <div className="text-xl font-bold text-emerald-600 mt-1 tabular-nums">
                    {formatCurrency(stats.income)}
                  </div>
                </div>
                <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200">
                  <div className="text-[11px] font-bold text-rose-700 uppercase tracking-wider">
                    Total Dépenses
                  </div>
                  <div className="text-xl font-bold text-rose-600 mt-1 tabular-nums">
                    {formatCurrency(stats.expenses)}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Récapitulatif par catégorie
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Catégorie
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-center">
                          Op.
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                          Recettes
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                          Dépenses
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                          Solde net
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {categorySummary.map((row) => (
                        <tr key={row.category}>
                          <td className="px-4 py-2.5 text-sm font-medium text-slate-900">
                            {row.category}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-slate-600 text-center tabular-nums">
                            {row.count}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-emerald-600 font-medium text-right whitespace-nowrap tabular-nums">
                            {formatCurrency(row.income)}
                          </td>
                          <td className="px-4 py-2.5 text-sm text-rose-600 font-medium text-right whitespace-nowrap tabular-nums">
                            {formatCurrency(row.expenses)}
                          </td>
                          <td
                            className={cn(
                              'px-4 py-2.5 text-sm font-bold text-right whitespace-nowrap tabular-nums',
                              row.net >= 0 ? 'text-emerald-600' : 'text-rose-600'
                            )}
                          >
                            {row.net >= 0 ? '+' : '-'} {formatCurrency(Math.abs(row.net))}
                          </td>
                        </tr>
                      ))}
                      {categorySummary.length === 0 && (
                        <tr>
                          <td colSpan={5} className="px-4 py-6 text-center text-slate-500 text-sm">
                            Aucune catégorie sur cette période.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider">
                  Détail des transactions
                </h3>
                <div className="border border-slate-200 rounded-xl overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Date
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Description
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                          Catégorie
                        </th>
                        <th className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                          Montant
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {transactions.map((t) => (
                        <tr key={t.id}>
                          <td className="px-4 py-3 text-sm text-slate-600 whitespace-nowrap">
                            {formatDateSlash(t.date)}
                          </td>
                          <td className="px-4 py-3 text-sm font-medium text-slate-900">
                            {t.description}
                          </td>
                          <td className="px-4 py-3 text-xs font-medium text-slate-600 whitespace-nowrap">
                            {t.category}
                          </td>
                          <td
                            className={cn(
                              'px-4 py-3 text-sm font-bold text-right whitespace-nowrap tabular-nums',
                              t.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                            )}
                          >
                            {t.type === 'income' ? '+' : '-'} {formatCurrency(t.amount)}
                          </td>
                        </tr>
                      ))}
                      {transactions.length === 0 && (
                        <tr>
                          <td colSpan={4} className="px-4 py-10 text-center text-slate-500 text-sm">
                            Aucune transaction à imprimer pour cette sélection.
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {printNotice && (
              <div className="mx-6 mb-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2 no-print">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{printNotice}</span>
              </div>
            )}

            <div className="p-6 bg-slate-50 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2.5 no-print">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg text-sm font-bold hover:bg-slate-100 transition-colors cursor-pointer whitespace-nowrap"
              >
                Fermer
              </button>
              <button
                type="button"
                onClick={onDownloadCsv}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-bold hover:bg-slate-100 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                Exporter CSV
              </button>
              <button
                type="button"
                onClick={onDownloadPdf}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-bold hover:bg-slate-100 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                Télécharger PDF
              </button>
              <button
                type="button"
                onClick={onPrint}
                className="px-4 py-2 bg-sky-500 text-white rounded-lg text-sm font-bold hover:bg-sky-600 transition-colors flex items-center gap-2 shadow-sm cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Imprimer maintenant
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
