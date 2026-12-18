import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Plus,
  History,
  Printer,
  Download,
  FileSpreadsheet,
  AlertCircle,
  Edit2,
  Trash2,
} from 'lucide-react';
import { format } from 'date-fns';
import { Transaction } from '../types';
import { cn, formatCurrency } from '../lib/utils';

interface HistoryModalProps {
  isOpen: boolean;
  transactions: Transaction[];
  dateRange: { start: string; end: string };
  userName: string;
  printNotice: string | null;
  formatDateShort: (dateStr: string) => string;
  formatDateSlash: (dateStr: string) => string;
  onChangeDateRange: (next: { start: string; end: string }) => void;
  onEditTransaction: (t: Transaction) => void;
  onDeleteTransaction: (t: Transaction) => void;
  onDownloadCsv: () => void;
  onDownloadPdf: () => void;
  onPrint: () => void;
  onClose: () => void;
}

export function HistoryModal({
  isOpen,
  transactions,
  dateRange,
  userName,
  printNotice,
  formatDateShort,
  formatDateSlash,
  onChangeDateRange,
  onEditTransaction,
  onDeleteTransaction,
  onDownloadCsv,
  onDownloadPdf,
  onPrint,
  onClose,
}: HistoryModalProps) {
  const periodBalance = transactions.reduce(
    (acc, t) => acc + (t.type === 'income' ? t.amount : -t.amount),
    0
  );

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
            <div className="p-6 border-b border-slate-100 flex items-center justify-between bg-slate-50 no-print">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-sky-100 rounded-lg">
                  <History className="w-5 h-5 text-sky-500" />
                </div>
                <div>
                  <h2 className="text-xl font-bold text-slate-900">Historique Complet</h2>
                  <p className="text-sm text-slate-500">
                    Consultez et filtrez toutes vos transactions
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Fermer l'historique"
                className="p-2 hover:bg-slate-200 rounded-full transition-colors cursor-pointer"
              >
                <Plus className="w-5 h-5 rotate-45 text-slate-500" />
              </button>
            </div>

            <div className="hidden print:block mb-8 border-b-2 border-slate-900 pb-4">
              <h1 className="text-2xl font-bold text-slate-900">Rapport de Caisse</h1>
              <div className="flex justify-between mt-4 text-sm">
                <div>
                  <p>
                    <strong>Période :</strong> Du {formatDateSlash(dateRange.start)} au{' '}
                    {formatDateSlash(dateRange.end)}
                  </p>
                  <p>
                    <strong>Utilisateur :</strong> {userName}
                  </p>
                  <p>
                    <strong>Date du rapport :</strong> {format(new Date(), 'dd/MM/yyyy HH:mm')}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-lg font-bold">
                    Solde Période : {formatCurrency(periodBalance)}
                  </p>
                </div>
              </div>
            </div>

            <div className="p-6 border-b border-slate-100 bg-white no-print">
              <div className="flex flex-wrap items-end gap-4">
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-400 uppercase">Du</label>
                  <input
                    type="date"
                    value={dateRange.start}
                    onChange={(e) => onChangeDateRange({ ...dateRange, start: e.target.value })}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs font-bold text-slate-400 uppercase">Au</label>
                  <input
                    type="date"
                    value={dateRange.end}
                    onChange={(e) => onChangeDateRange({ ...dateRange, end: e.target.value })}
                    className="px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
                <div className="flex-1" />
                <div className="text-right">
                  <div className="text-xs font-bold text-slate-400 uppercase">Total Période</div>
                  <div className="text-lg font-bold text-sky-500 tabular-nums">
                    {formatCurrency(periodBalance)}
                  </div>
                </div>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto p-0 printable-scroll">
              <table className="w-full text-left border-collapse">
                <thead className="bg-slate-50 sticky top-0 z-10">
                  <tr>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Date
                    </th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Description
                    </th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Catégorie
                    </th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right">
                      Montant
                    </th>
                    <th className="px-6 py-3 text-xs font-semibold text-slate-500 uppercase tracking-wider text-right no-print">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {transactions.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/50 transition-colors group">
                      <td className="px-6 py-4 text-sm text-slate-600 whitespace-nowrap">
                        {formatDateShort(t.date)}
                      </td>
                      <td className="px-6 py-4">
                        <div className="text-sm font-medium text-slate-900">{t.description}</div>
                      </td>
                      <td className="px-6 py-4 text-xs font-medium text-slate-600 whitespace-nowrap">
                        {t.category}
                      </td>
                      <td
                        className={cn(
                          'px-6 py-4 text-sm font-bold text-right whitespace-nowrap tabular-nums',
                          t.type === 'income' ? 'text-emerald-600' : 'text-rose-600'
                        )}
                      >
                        {t.type === 'income' ? '+' : '-'} {formatCurrency(t.amount)}
                      </td>
                      <td className="px-6 py-4 text-right no-print">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onEditTransaction(t)}
                            className="p-1.5 text-slate-500 hover:text-amber-600 hover:bg-amber-50 rounded-md transition-all cursor-pointer"
                            title="Modifier"
                          >
                            <Edit2 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onDeleteTransaction(t)}
                            className="p-1.5 text-slate-500 hover:text-rose-600 hover:bg-rose-50 rounded-md transition-all cursor-pointer"
                            title="Supprimer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                  {transactions.length === 0 && (
                    <tr>
                      <td colSpan={5} className="px-6 py-12 text-center text-slate-500">
                        Aucune transaction pour cette période.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {printNotice && (
              <div className="mx-6 mt-3 p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-start gap-2 no-print">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                <span>{printNotice}</span>
              </div>
            )}

            <div className="p-6 bg-slate-50 border-t border-slate-100 flex flex-wrap justify-end gap-2.5 no-print">
              <button
                type="button"
                onClick={onDownloadCsv}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-bold hover:bg-slate-100 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                CSV
              </button>
              <button
                type="button"
                onClick={onDownloadPdf}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-700 rounded-lg text-sm font-bold hover:bg-slate-100 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Download className="w-4 h-4" />
                PDF
              </button>
              <button
                type="button"
                onClick={onPrint}
                className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-lg text-sm font-bold hover:bg-slate-50 transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap"
              >
                <Printer className="w-4 h-4" />
                Imprimer
              </button>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 bg-sky-500 text-white rounded-lg text-sm font-bold hover:bg-sky-600 transition-colors cursor-pointer whitespace-nowrap"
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
