import { jsPDF } from 'jspdf';
import type { Order, StoreSettings } from '../types';
import { formatDateTime, formatRupiah } from './format';

export function downloadOrderReceiptPdf(order: Order, settings: StoreSettings): void {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a5',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentWidth = pageWidth - margin * 2;
  let y = 14;

  // Header Pink Fanta Banner
  doc.setFillColor(253, 242, 248);
  doc.roundedRect(margin, y - 5, contentWidth, 22, 3, 3, 'F');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(190, 24, 93);
  doc.text(settings.storeName, pageWidth / 2, y + 3, { align: 'center' });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  const addressLines = doc.splitTextToSize(settings.address || '', contentWidth - 10);
  doc.text(addressLines, pageWidth / 2, y + 9, { align: 'center' });

  y += 24;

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
