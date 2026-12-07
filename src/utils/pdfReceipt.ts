import { jsPDF } from 'jspdf';
import { DEFAULT_KAYYISA_LOGO_URL, sanitizeLogoUrl } from '../components/BrandLogo';
import type { Expense, Order, StoreSettings } from '../types';
import type { FinancialSummary } from './business';
import { formatDateTime, formatRupiah, formatShortDate, toLocalDateKey } from './format';

async function loadLogoAsJpegDataUrl(src: string): Promise<string | null> {
  if (typeof window === 'undefined' || !src) return null;
  if (src.startsWith('data:image/jpeg') || src.startsWith('data:image/jpg')) {
    return src;
  }

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    let settled = false;
    const done = (val: string | null) => {
      if (settled) return;
      settled = true;
      resolve(val);
    };
    const timer = window.setTimeout(() => done(null), 1500);

    img.onload = () => {
      window.clearTimeout(timer);
      try {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          done(null);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, size, size);
        const minSide = Math.min(img.width || size, img.height || size);
        const sx = ((img.width || size) - minSide) / 2;
        const sy = ((img.height || size) - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        done(canvas.toDataURL('image/jpeg', 0.9));
      } catch {
        done(null);
      }
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      done(null);
    };
    img.src = src;
  });
}

async function resolveReceiptLogoDataUrl(settings: StoreSettings): Promise<string | null> {
  const custom = sanitizeLogoUrl(settings.customLogoUrl);
  if (custom) {
    const loaded = await loadLogoAsJpegDataUrl(custom);
    if (loaded) return loaded;
  }
  return loadLogoAsJpegDataUrl(DEFAULT_KAYYISA_LOGO_URL);
}

export async function downloadOrderReceiptPdf(
  order: Order,
  settings: StoreSettings
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 13;

  // Kop Struk Pink Fanta Banner + Logo Kedai Jajanan Kayyisa
  const headerH = 26;
  doc.setFillColor(253, 242, 248);
  doc.roundedRect(margin, y - 4, contentWidth, headerH, 3, 3, 'F');
  doc.setDrawColor(244, 114, 182);
  doc.roundedRect(margin, y - 4, contentWidth, headerH, 3, 3, 'S');

  const logoDataUrl = await resolveReceiptLogoDataUrl(settings);
  const logoSize = 18;
  const logoX = margin + 4;
  const logoY = y;

  if (logoDataUrl) {
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(logoX - 0.6, logoY - 0.6, logoSize + 1.2, logoSize + 1.2, 2.2, 2.2, 'F');
    doc.addImage(logoDataUrl, 'JPEG', logoX, logoY, logoSize, logoSize);
  } else {
    doc.setFillColor(236, 72, 153);
    doc.roundedRect(logoX, logoY, logoSize, logoSize, 3, 3, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(255, 255, 255);
    doc.text('KJ', logoX + logoSize / 2, logoY + 11.5, { align: 'center' });
  }

  const textStartX = logoX + logoSize + 5;
  const textMaxW = contentWidth - (logoSize + 12);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(190, 24, 93);
  doc.text(settings.storeName || 'Kedai Jajanan Kayyisa', textStartX, y + 6, {
    maxWidth: textMaxW,
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(71, 85, 105);
  const subtitleText = [settings.tagline, settings.address]
    .map((s) => (s || '').trim())
    .filter(Boolean)
    .join(' · ');
  const addressLines = doc.splitTextToSize(subtitleText || settings.address || '', textMaxW);
  doc.text(addressLines.slice(0, 2), textStartX, y + 11.5);

  y += headerH + 2;

  // Garis pemisah
  doc.setDrawColor(244, 114, 182);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Info Pesanan
  doc.setFontSize(9);
  const metaRows: Array<[string, string]> = [
    ['No. Order', order.orderNumber],
    ['Tanggal', formatDateTime(order.createdAt)],
    ['Pemesan', order.customerName],
    ['No. WhatsApp', order.customerWhatsapp || '-'],
    ['Tipe & Bayar', `${order.orderType} (${order.paymentMethod})`],
    ['Status', order.status],
  ];

  for (const [label, value] of metaRows) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(label, margin, y);
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(30, 41, 59);
    doc.text(String(value), pageWidth - margin, y, { align: 'right' });
    y += 5;
  }

  if (order.orderType === 'Antar ke Alamat' && order.deliveryAddress) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text('Alamat Antar:', margin, y);
    y += 4;
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(30, 41, 59);
    const addr = doc.splitTextToSize(order.deliveryAddress, contentWidth);
    doc.text(addr, margin, y);
    y += addr.length * 4 + 2;
  }

  y += 2;
  doc.line(margin, y, pageWidth - margin, y);
  y += 6;

  // Header Daftar Item
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(190, 24, 93);
  doc.text('Rincian Pesanan', margin, y);
  y += 5;

  for (const item of order.items) {
    if (y > 185) {
      doc.addPage();
      y = 14;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(30, 41, 59);
    const nameLines = doc.splitTextToSize(item.name, contentWidth - 32);
    doc.text(nameLines, margin, y);

    doc.setFont('helvetica', 'bold');
    doc.text(
      formatRupiah(item.price * item.quantity),
      pageWidth - margin,
      y,
      { align: 'right' }
    );
    y += nameLines.length * 4;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(`${item.quantity} x ${formatRupiah(item.price)}`, margin, y);
    y += 5;
  }

  if (order.notes) {
    y += 1;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    const noteLines = doc.splitTextToSize(`Catatan: ${order.notes}`, contentWidth);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 4 + 2;
  }

  y += 2;
  doc.line(margin, y, pageWidth - margin, y);
  y += 7;

  // Total Pembayaran
  doc.setFillColor(253, 242, 248);
  doc.roundedRect(margin, y - 4.5, contentWidth, 10, 2, 2, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(30, 41, 59);
  doc.text('Total Pembayaran', margin + 3, y + 2);
  doc.setTextColor(190, 24, 93);
  doc.text(formatRupiah(order.totalAmount), pageWidth - margin - 3, y + 2, {
    align: 'right',
  });

  y += 14;
  doc.setLineDashPattern([], 0);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'Terima kasih telah berbelanja di Kedai Jajanan Kayyisa!',
    pageWidth / 2,
    y,
    { align: 'center' }
  );

  doc.save(`struk-${order.orderNumber}.pdf`);
}

function drawA4ReportHeader(
  doc: jsPDF,
  storeName: string,
  title: string,
  subtitle: string
): number {
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;

  doc.setFillColor(253, 242, 248);
  doc.roundedRect(margin, 12, contentWidth, 24, 3, 3, 'F');
  doc.setDrawColor(244, 114, 182);
  doc.roundedRect(margin, 12, contentWidth, 24, 3, 3, 'S');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(190, 24, 93);
  doc.text(storeName, margin + 5, 20);

  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(title, margin + 5, 27);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text(subtitle, margin + 5, 32.5);
  doc.text(`Dicetak: ${formatDateTime(new Date().toISOString())}`, pageWidth - margin - 5, 20, {
    align: 'right',
  });

  return 44;
}

export function downloadOrdersReportPdf(
  orders: Order[],
  settings: StoreSettings,
  filterSummary: string
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = drawA4ReportHeader(
    doc,
    settings.storeName,
    'Laporan Daftar Pesanan',
    `Filter: ${filterSummary}`
  );

  const completed = orders.filter((o) => o.status === 'Selesai');
  const totalOmzet = completed.reduce((s, o) => s + o.totalAmount, 0);
  const pendingCount = orders.filter((o) => o.status === 'Menunggu Konfirmasi').length;

  // Ringkasan KPI
  doc.setFillColor(255, 251, 253);
  doc.setDrawColor(251, 207, 232);
  doc.roundedRect(margin, y, contentWidth, 16, 2.5, 2.5, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(100, 116, 139);
  doc.text('Total Pesanan', margin + 5, y + 6);
  doc.text('Selesai', margin + 48, y + 6);
  doc.text('Menunggu', margin + 88, y + 6);
  doc.text('Omzet (Selesai)', pageWidth - margin - 5, y + 6, { align: 'right' });

  doc.setFontSize(11);
  doc.setTextColor(30, 41, 59);
  doc.text(`${orders.length}`, margin + 5, y + 12.5);
  doc.setTextColor(5, 150, 105);
  doc.text(`${completed.length}`, margin + 48, y + 12.5);
  doc.setTextColor(217, 119, 6);
  doc.text(`${pendingCount}`, margin + 88, y + 12.5);
  doc.setTextColor(190, 24, 93);
  doc.text(formatRupiah(totalOmzet), pageWidth - margin - 5, y + 12.5, { align: 'right' });

  y += 23;

  // Header Tabel
  const drawTableHeader = () => {
    doc.setFillColor(253, 242, 248);
    doc.rect(margin, y, contentWidth, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(190, 24, 93);
    doc.text('No. Order & Tgl', margin + 2.5, y + 5.2);
    doc.text('Pelanggan', margin + 42, y + 5.2);
    doc.text('Item Menu', margin + 84, y + 5.2);
    doc.text('Status', margin + 138, y + 5.2);
    doc.text('Total', pageWidth - margin - 2.5, y + 5.2, { align: 'right' });
    y += 10;
  };

  drawTableHeader();

  if (orders.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text('Tidak ada data pesanan pada filter ini.', margin + 2.5, y + 4);
  } else {
    for (const order of orders) {
      const itemsText = order.items.map((i) => `${i.quantity}x ${i.name}`).join(', ');
      const itemLines = doc.splitTextToSize(itemsText || '-', 50);
      const rowHeight = Math.max(9, itemLines.length * 4 + 4);

      if (y + rowHeight > 280) {
        doc.addPage();
        y = 16;
        drawTableHeader();
      }

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(order.orderNumber, margin + 2.5, y + 3.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(formatShortDate(order.createdAt), margin + 2.5, y + 7.2);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(doc.splitTextToSize(order.customerName, 38)[0] || '-', margin + 42, y + 3.5);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.2);
      doc.setTextColor(100, 116, 139);
      doc.text(order.customerWhatsapp || order.source, margin + 42, y + 7.2);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(51, 65, 85);
      doc.text(itemLines, margin + 84, y + 3.8);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(190, 24, 93);
      doc.text(order.status === 'Menunggu Konfirmasi' ? 'Menunggu' : order.status, margin + 138, y + 4);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(formatRupiah(order.totalAmount), pageWidth - margin - 2.5, y + 4, {
        align: 'right',
      });

      y += rowHeight;
      doc.setDrawColor(251, 207, 232);
      doc.line(margin, y - 1, pageWidth - margin, y - 1);
    }
  }

  doc.save(`daftar-pesanan-kayyisa-${toLocalDateKey(new Date())}.pdf`);
}

export function downloadFinanceReportPdf(
  orders: Order[],
  expenses: Expense[],
  summary: FinancialSummary,
  settings: StoreSettings,
  periodLabel: string
): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = drawA4ReportHeader(
    doc,
    settings.storeName,
    'Laporan Keuangan, HPP & Pengeluaran',
    `Periode: ${periodLabel}`
  );

  // Ringkasan 4 Metrik Keuangan
  const colW = (contentWidth - 6) / 2;
  const cards: Array<{ label: string; value: string; sub: string; color: [number, number, number] }> = [
    {
      label: 'Total Omzet (Pendapatan Kotor)',
      value: formatRupiah(summary.totalOmzet),
      sub: `${summary.completedOrderCount} pesanan selesai`,
      color: [190, 24, 93],
    },
    {
      label: 'Total HPP Produk Terjual',
      value: formatRupiah(summary.totalHpp),
      sub: 'Akumulasi modal produk terjual',
      color: [30, 41, 59],
    },
    {
      label: 'Pengeluaran Operasional',
      value: formatRupiah(summary.totalOperationalExpense),
      sub: `Total Modal (HPP + Ops): ${formatRupiah(summary.totalModal)}`,
      color: [180, 83, 9],
    },
    {
      label: 'Laba Bersih',
      value: formatRupiah(summary.labaBersih),
      sub: `Margin bersih: ${summary.grossMarginPct}%`,
      color: summary.labaBersih >= 0 ? [5, 150, 105] : [225, 29, 72],
    },
  ];

  cards.forEach((card, idx) => {
    const col = idx % 2;
    const row = Math.floor(idx / 2);
    const x = margin + col * (colW + 6);
    const cardY = y + row * 22;

    doc.setFillColor(255, 251, 253);
    doc.setDrawColor(251, 207, 232);
    doc.roundedRect(x, cardY, colW, 19, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(100, 116, 139);
    doc.text(card.label, x + 4, cardY + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(card.color[0], card.color[1], card.color[2]);
    doc.text(card.value, x + 4, cardY + 12.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.3);
    doc.setTextColor(100, 116, 139);
    doc.text(card.sub, x + 4, cardY + 16.8);
  });

  y += 49;

  // Bagian 1: Rincian Pesanan Selesai
  const completedOrders = orders.filter((o) => o.status === 'Selesai');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(190, 24, 93);
  doc.text(`Rincian Penjualan Selesai (${completedOrders.length})`, margin, y);
  y += 4;

  const drawSalesHeader = () => {
    doc.setFillColor(253, 242, 248);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(190, 24, 93);
    doc.text('No. Order', margin + 2.5, y + 5);
    doc.text('Tanggal', margin + 35, y + 5);
    doc.text('Pelanggan', margin + 62, y + 5);
    doc.text('Omzet', margin + 125, y + 5, { align: 'right' });
    doc.text('HPP', margin + 153, y + 5, { align: 'right' });
    doc.text('Laba', pageWidth - margin - 2.5, y + 5, { align: 'right' });
    y += 9.5;
  };

  drawSalesHeader();

  if (completedOrders.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada pesanan berstatus Selesai pada periode ini.', margin + 2.5, y + 3);
    y += 10;
  } else {
    for (const o of completedOrders) {
      if (y > 276) {
        doc.addPage();
        y = 16;
        drawSalesHeader();
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(o.orderNumber, margin + 2.5, y + 3);
      doc.text(formatShortDate(o.createdAt), margin + 35, y + 3);
      doc.text(doc.splitTextToSize(o.customerName, 42)[0] || '-', margin + 62, y + 3);
      doc.text(formatRupiah(o.totalAmount), margin + 125, y + 3, { align: 'right' });
      doc.text(formatRupiah(o.totalCost), margin + 153, y + 3, { align: 'right' });
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(5, 150, 105);
      doc.text(formatRupiah(o.totalAmount - o.totalCost), pageWidth - margin - 2.5, y + 3, {
        align: 'right',
      });

      y += 6.5;
      doc.setDrawColor(251, 207, 232);
      doc.line(margin, y - 1.5, pageWidth - margin, y - 1.5);
    }
  }

  y += 6;
  if (y > 255) {
    doc.addPage();
    y = 16;
  }

  // Bagian 2: Rincian Pengeluaran Operasional
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(190, 24, 93);
  doc.text(`Rincian Pengeluaran Operasional (${expenses.length})`, margin, y);
  y += 4;

  const drawExpenseHeader = () => {
    doc.setFillColor(253, 242, 248);
    doc.rect(margin, y, contentWidth, 7.5, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(190, 24, 93);
    doc.text('Tanggal', margin + 2.5, y + 5);
    doc.text('Keterangan', margin + 32, y + 5);
    doc.text('Kategori', margin + 112, y + 5);
    doc.text('Nominal', pageWidth - margin - 2.5, y + 5, { align: 'right' });
    y += 9.5;
  };

  drawExpenseHeader();

  if (expenses.length === 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text('Belum ada pengeluaran operasional pada periode ini.', margin + 2.5, y + 3);
  } else {
    for (const exp of expenses) {
      if (y > 276) {
        doc.addPage();
        y = 16;
        drawExpenseHeader();
      }
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(30, 41, 59);
      doc.text(formatShortDate(exp.date), margin + 2.5, y + 3);
      doc.text(doc.splitTextToSize(exp.title, 74)[0] || '-', margin + 32, y + 3);
      doc.text(exp.category, margin + 112, y + 3);
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(180, 83, 9);
      doc.text(formatRupiah(exp.amount), pageWidth - margin - 2.5, y + 3, { align: 'right' });

      y += 6.5;
      doc.setDrawColor(251, 207, 232);
      doc.line(margin, y - 1.5, pageWidth - margin, y - 1.5);
    }
  }

  doc.save(`laporan-keuangan-kayyisa-${toLocalDateKey(new Date())}.pdf`);
}
