export type TransactionType = 'income' | 'expense';

export interface Transaction {
  id: string;
  date: string;
  description: string;
  amount: number;
  type: TransactionType;
  category: string;
}

export interface CategoryItem {
  id: string;
  name: string;
  type: TransactionType;
}

export const CATEGORIES: Record<TransactionType, string[]> = {
  income: [
    'Ventes',
    'Prestations',
    'Factures encaissées',
    'Autres recettes',
  ],
  expense: [
    'Achats & Stock',
    'Loyer & Charges',
    'Transport & Livraison',
    'Marketing',
    'Fournitures',
    'Autres dépenses',
  ],
};
