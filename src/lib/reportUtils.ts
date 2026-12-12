import { jsPDF } from 'jspdf';
import type { WeeklyReport, WeeklyReportItem } from '../types.ts';
import { HOTEL_LOGO_URL, HOTEL_NAME } from './branding.ts';

export function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  }).format(d);
}

export function partitionReportItems(items: WeeklyReportItem[]): {
  available: WeeklyReportItem[];
  outOfStock: WeeklyReportItem[];
} {
  const available = items.filter((item) => item.currentQuantity > 0);
  const outOfStock = items.filter((item) => item.currentQuantity === 0);
  return { available, outOfStock };
}

export function generateWhatsAppReportText(report: WeeklyReport): string {
  const { available, outOfStock } = partitionReportItems(report.items);
  const dateLabel = formatDateTime(report.submittedAt);

  const lines: string[] = [
    HOTEL_NAME.toUpperCase(),
    'HOUSEKEEPING STORE',
    'WEEKLY INVENTORY REPORT',
    `Date: ${dateLabel}`,
    '',
    'AVAILABLE STOCK',
    '',
  ];

  if (available.length === 0) {
    lines.push('None');
  } else {
    available.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.name} – ${item.currentQuantity} ${item.unit}`);
    });
  }

  lines.push('', 'OUT OF STOCK', '');

  if (outOfStock.length === 0) {
    lines.push('None');
  } else {
    outOfStock.forEach((item, index) => {
      lines.push(`${index + 1}. ${item.name} – 0 ${item.unit}`);
    });
  }

  return lines.join('\n');
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to execCommand fallback
    }
  }
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.style.position = 'fixed';
  textarea.style.left = '-9999px';
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  textarea.remove();
  return ok;
}

async function loadLogoDataUrl(): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Image load failed'));
      img.src = HOTEL_LOGO_URL;
    });
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 200;
    canvas.height = img.naturalHeight || 200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0);
    return canvas.toDataURL('image/jpeg', 0.92);
  } catch {
    return null;
  }
}

export async function downloadReportPdf(report: WeeklyReport): Promise<void> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 15;
  const contentWidth = pageWidth - margin * 2;
  const { available, outOfStock } = partitionReportItems(report.items);
  const logoDataUrl = await loadLogoDataUrl();

  // Executive Navy Banner
  doc.setFillColor(11, 31, 58); // #0B1F3A
  doc.rect(0, 0, pageWidth, 36, 'F');

  let textStartX = margin;
  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(margin, 6, 24, 24, 2, 2, 'F');
    doc.addImage(logoDataUrl, 'JPEG', margin + 1, 7, 22, 22);
    textStartX = margin + 28;
  }

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text(HOTEL_NAME.toUpperCase(), textStartX, 13);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text('HOUSEKEEPING STORE', textStartX, 20);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text('WEEKLY INVENTORY REPORT', textStartX, 26);

  doc.setFontSize(9);
  doc.text(`Week #${report.weekNumber}`, pageWidth - margin, 13, { align: 'right' });
  doc.text(`Date: ${formatDateTime(report.submittedAt)}`, pageWidth - margin, 20, {
    align: 'right',
  });
  doc.text(`Prepared by: ${report.submittedBy}`, pageWidth - margin, 26, {
    align: 'right',
  });

  let y = 45;

  // Summary strip
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.rect(margin, y, contentWidth, 14, 'FD');
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text(
    `Total Registered: ${report.summary.totalItems}   |   Available: ${report.summary.availableItems}   |   Out of Stock: ${report.summary.outOfStockItems}   |   Low Stock Warnings: ${report.summary.lowStockItems}`,
    margin + 4,
    y + 9,
  );
  y += 22;

  const ensurePageSpace = (needed: number) => {
    if (y + needed > pageHeight - 18) {
      doc.addPage();
      y = 18;
    }
  };

  const renderSection = (
    title: string,
    items: WeeklyReportItem[],
    accentRgb: [number, number, number],
  ) => {
    ensurePageSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(accentRgb[0], accentRgb[1], accentRgb[2]);
    doc.text(`${title} (${items.length})`, margin, y);
    y += 4;
    doc.setDrawColor(203, 213, 225);
    doc.line(margin, y, pageWidth - margin, y);
    y += 5;

    if (items.length === 0) {
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(9.5);
      doc.setTextColor(100, 116, 139);
      doc.text('None', margin + 2, y);
      y += 8;
      return;
    }

    // Table header
    doc.setFillColor(241, 245, 249);
    doc.rect(margin, y - 4, contentWidth, 7, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(51, 65, 85);
    doc.text('#', margin + 2, y + 1);
    doc.text('Item Name', margin + 12, y + 1);
    doc.text('Category', margin + 88, y + 1);
    doc.text('Qty & Unit', pageWidth - margin - 24, y + 1, { align: 'right' });
    doc.text('Change', pageWidth - margin - 2, y + 1, { align: 'right' });
    y += 7;

    items.forEach((item, idx) => {
      ensurePageSpace(8);
      if (idx % 2 === 1) {
        doc.setFillColor(248, 250, 252);
        doc.rect(margin, y - 4, contentWidth, 6.5, 'F');
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(String(idx + 1), margin + 2, y);

      const nameText = item.name.length > 36 ? `${item.name.slice(0, 34)}...` : item.name;
      doc.text(nameText, margin + 12, y);

      doc.setTextColor(100, 116, 139);
      doc.setFontSize(8);
      const catText =
        item.category.length > 26 ? `${item.category.slice(0, 24)}...` : item.category;
      doc.text(catText, margin + 88, y);

      doc.setTextColor(15, 23, 42);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.text(
        `${item.currentQuantity} ${item.unit}`,
        pageWidth - margin - 24,
        y,
        { align: 'right' },
      );

      const deltaText =
        item.delta > 0 ? `+${item.delta}` : item.delta < 0 ? `${item.delta}` : '0';
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(
        item.delta > 0 ? 21 : item.delta < 0 ? 185 : 100,
        item.delta > 0 ? 128 : item.delta < 0 ? 28 : 116,
        item.delta > 0 ? 61 : item.delta < 0 ? 28 : 139,
      );
      doc.text(deltaText, pageWidth - margin - 2, y, { align: 'right' });

      y += 6.5;
    });

    y += 6;
  };

  renderSection('AVAILABLE STOCK', available, [11, 31, 58]);
  renderSection('OUT OF STOCK', outOfStock, [185, 28, 28]);

  if (report.notes) {
    ensurePageSpace(16);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(15, 23, 42);
    doc.text('Storekeeper Notes:', margin, y);
    y += 5;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(71, 85, 105);
    const wrapped = doc.splitTextToSize(report.notes, contentWidth);
    doc.text(wrapped, margin, y);
  }

  const pageCount = doc.getNumberOfPages();
  for (let i = 1; i <= pageCount; i++) {
    doc.setPage(i);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Housekeeping Store Management · Page ${i} of ${pageCount}`,
      pageWidth / 2,
      pageHeight - 8,
      { align: 'center' },
    );
  }

  doc.save(`housekeeping-weekly-report-w${report.weekNumber}-${report.submittedAt.slice(0, 10)}.pdf`);
}
