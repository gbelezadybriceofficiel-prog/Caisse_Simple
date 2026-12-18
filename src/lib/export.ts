import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format, isValid, parseISO } from 'date-fns';
import { Transaction } from '../types';
import { formatCurrency } from './utils';

export interface CategorySummaryRow {
  category: string;
  count: number;
  income: number;
  expenses: number;
  net: number;
}

export function formatPdfCurrency(amount: number): string {
  return formatCurrency(amount).replace(/[\u00a0\u202f]/g, ' ');
}

function formatDateSafe(dateStr: string): string {
  if (!dateStr) return '—';
  const parsed = parseISO(dateStr);
  return isValid(parsed) ? format(parsed, 'dd/MM/yyyy') : dateStr;
}

function escapeCsvCell(value: string): string {
  if (/[;"\r\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

function formatCsvNumber(value: number): string {
  if (Number.isInteger(value)) {
    return String(value);
  }
  return value.toFixed(2).replace('.', ',');
}

function slugifyFilename(value: string): string {
  const normalized = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return normalized || 'cahier-de-caisse';
}

export function buildCategorySummary(items: Transaction[]): CategorySummaryRow[] {
  const map = new Map<string, CategorySummaryRow>();

  for (const t of items) {
    const label = t.category?.trim() || 'Sans catégorie';
    const existing = map.get(label) ?? {
      category: label,
      count: 0,
      income: 0,
      expenses: 0,
      net: 0,
    };
    existing.count += 1;
    if (t.type === 'income') {
      existing.income += t.amount;
    } else {
      existing.expenses += t.amount;
    }
    existing.net = existing.income - existing.expenses;
    map.set(label, existing);
  }

  return Array.from(map.values()).sort(
    (a, b) => b.income + b.expenses - (a.income + a.expenses)
  );
}

export function exportTransactionsCsv(
  items: Transaction[],
  filenamePrefix = 'cahier-de-caisse'
): void {
  const headers = [
    'Date',
    'Type',
    'Catégorie',
    'Description',
    'Montant (XOF)',
    'Signé (XOF)',
  ];

  const rows = items.map((t) => {
    const signedAmount = t.type === 'income' ? t.amount : -t.amount;
    const formattedDate = formatDateSafe(t.date);
    const typeLabel = t.type === 'income' ? 'Recette' : 'Dépense';
    const categoryLabel = t.category?.trim() || 'Sans catégorie';

    return [
      escapeCsvCell(formattedDate),
      escapeCsvCell(typeLabel),
      escapeCsvCell(categoryLabel),
      escapeCsvCell(t.description),
      formatCsvNumber(t.amount),
      formatCsvNumber(signedAmount),
    ].join(';');
  });

  const csvContent = '\uFEFF' + [headers.map(escapeCsvCell).join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const link = document.createElement('a');
  link.href = url;
  link.download = `${slugifyFilename(filenamePrefix)}-${format(new Date(), 'yyyy-MM-dd')}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportReportPdf(
  items: Transaction[],
  title: string,
  subtitle: string,
  filenamePrefix = 'cahier-de-caisse',
  userName?: string
): void {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();

  const income = items
    .filter((t) => t.type === 'income')
    .reduce((acc, t) => acc + t.amount, 0);
  const expenses = items
    .filter((t) => t.type === 'expense')
    .reduce((acc, t) => acc + t.amount, 0);
  const balance = income - expenses;
  const categorySummary = buildCategorySummary(items);

  // Header banner
  doc.setFillColor(14, 165, 233);
  doc.rect(0, 0, pageWidth, 28, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.text('Cahier de Caisse', 14, 12);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(title, 14, 20);
  doc.text(
    `Édité le ${format(new Date(), 'dd/MM/yyyy à HH:mm')}`,
    pageWidth - 14,
    12,
    { align: 'right' }
  );
  if (userName?.trim()) {
    doc.text(`Utilisateur : ${userName.trim()}`, pageWidth - 14, 20, {
      align: 'right',
    });
  }

  // Subtitle
  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text(subtitle, 14, 36);

  // 3 Summary cards
  const boxY = 42;
  const boxW = (pageWidth - 28 - 8) / 3;
  const boxes = [
    {
      label: 'SOLDE PÉRIODE',
      value: formatPdfCurrency(balance),
      color: balance >= 0 ? ([15, 23, 42] as const) : ([225, 29, 72] as const),
    },
    {
      label: 'TOTAL RECETTES',
      value: formatPdfCurrency(income),
      color: [5, 150, 105] as const,
    },
    {
      label: 'TOTAL DÉPENSES',
      value: formatPdfCurrency(expenses),
      color: [225, 29, 72] as const,
    },
  ];

  boxes.forEach((box, idx) => {
    const x = 14 + idx * (boxW + 4);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(x, boxY, boxW, 18, 2, 2, 'FD');
    doc.setTextColor(100, 116, 139);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.text(box.label, x + 4, boxY + 6);
    doc.setTextColor(box.color[0], box.color[1], box.color[2]);
    doc.setFontSize(11);
    doc.text(box.value, x + 4, boxY + 13.5);
  });

  let nextY = 68;

  // Récapitulatif par catégorie
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Récapitulatif par catégorie', 14, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: 14, right: 14, bottom: 16 },
    head: [['Catégorie', 'Op.', 'Recettes', 'Dépenses', 'Solde net']],
    body:
      categorySummary.length > 0
        ? categorySummary.map((row) => [
            row.category,
            String(row.count),
            formatPdfCurrency(row.income),
            formatPdfCurrency(row.expenses),
            `${row.net >= 0 ? '+' : '-'} ${formatPdfCurrency(Math.abs(row.net))}`,
          ])
        : [['Aucune catégorie sur cette sélection', '0', '0 FCFA', '0 FCFA', '0 FCFA']],
    styles: {
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [71, 85, 105],
      fontStyle: 'bold',
    },
    columnStyles: {
      1: { halign: 'center', cellWidth: 16 },
      2: { halign: 'right', cellWidth: 34, textColor: [5, 150, 105] },
      3: { halign: 'right', cellWidth: 34, textColor: [225, 29, 72] },
      4: { halign: 'right', cellWidth: 38, fontStyle: 'bold' },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const row = categorySummary[data.row.index];
        if (row) {
          data.cell.styles.textColor =
            row.net >= 0 ? [5, 150, 105] : [225, 29, 72];
        }
      }
    },
  });

  const lastTableEnd =
    (doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100;
  nextY = lastTableEnd + 10;
  if (nextY > pageHeight - 40) {
    doc.addPage();
    nextY = 20;
  }

  // Détail des transactions
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('Détail des transactions', 14, nextY);

  autoTable(doc, {
    startY: nextY + 3,
    margin: { left: 14, right: 14, bottom: 16 },
    head: [['Date', 'Description', 'Catégorie', 'Type', 'Montant']],
    body:
      items.length > 0
        ? items.map((t) => [
            formatDateSafe(t.date),
            t.description,
            t.category?.trim() || 'Sans catégorie',
            t.type === 'income' ? 'Recette' : 'Dépense',
            `${t.type === 'income' ? '+' : '-'} ${formatPdfCurrency(t.amount)}`,
          ])
        : [['', 'Aucune transaction pour cette sélection', '', '', '']],
    styles: {
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: [30, 41, 59],
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [71, 85, 105],
      fontStyle: 'bold',
    },
    columnStyles: {
      0: { cellWidth: 23 },
      2: { cellWidth: 34 },
      3: { cellWidth: 22 },
      4: { halign: 'right', fontStyle: 'bold', cellWidth: 36 },
    },
    didParseCell: (data) => {
      if (data.section === 'body' && data.column.index === 4) {
        const item = items[data.row.index];
        if (item) {
          data.cell.styles.textColor =
            item.type === 'income' ? [5, 150, 105] : [225, 29, 72];
        }
      }
    },
  });

  // Page numbering
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(`Cahier de Caisse — ${title}`, 14, pageHeight - 8);
    doc.text(`Page ${i} / ${totalPages}`, pageWidth - 14, pageHeight - 8, {
      align: 'right',
    });
  }

  doc.save(`${slugifyFilename(filenamePrefix)}-${format(new Date(), 'yyyy-MM-dd')}.pdf`);
}

export const exportTransactionsToCsv = exportTransactionsCsv;
export const exportTransactionsToPdf = exportReportPdf;
