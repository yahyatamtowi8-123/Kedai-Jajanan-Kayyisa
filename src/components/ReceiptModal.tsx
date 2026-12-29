import { useState } from 'react';
import { BellRing, Check, Copy, FileDown, MessageCircle, X } from 'lucide-react';
import type { Order, StoreSettings } from '../types';
import { formatDateTime, formatRupiah, normalizeWhatsAppNumber } from '../utils/format';
import {
  buildAdminWhatsAppOrderText,
  buildWhatsAppReceiptText,
  buildWhatsAppUrl,
} from '../utils/business';
import { downloadOrderReceiptPdf } from '../utils/pdfReceipt';
import { BrandLogo } from './BrandLogo';
import { QrisPaymentSection } from './QrisPaymentSection';

interface ReceiptModalProps {
  order: Order | null;
  settings: StoreSettings;
  title?: string;
  subtitle?: string;
  targetPhone?: 'store' | 'customer';
  onClose: () => void;
}

export function ReceiptModal({
  order,
  settings,
  title = 'Detail Struk Pesanan',
  subtitle,
  targetPhone = 'customer',
  onClose,
}: ReceiptModalProps) {
  const [copiedWa, setCopiedWa] = useState(false);
  if (!order) return null;

  const receiptText =
    targetPhone === 'customer'
      ? buildAdminWhatsAppOrderText(order, settings)
      : buildWhatsAppReceiptText(order, settings);
  const rawDestination =
    targetPhone === 'store' ? settings.whatsappNumber : order.customerWhatsapp;
  const normalizedDestination = normalizeWhatsAppNumber(rawDestination || '');
  const waUrl = buildWhatsAppUrl(normalizedDestination, receiptText);

  const handleCopyWaText = async () => {
    try {
      await navigator.clipboard.writeText(receiptText);
      setCopiedWa(true);
      window.setTimeout(() => setCopiedWa(false), 2500);
    } catch {
      // Clipboard dibatasi oleh browser
    }
  };

  return (
    <div
      className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-xs p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="receipt-modal-title"
    >
      <div className="w-full max-w-md rounded-2xl bg-white border border-pink-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-5 py-4 border-b border-pink-100 bg-[#FDF2F8]">
          <div>
            <h2 id="receipt-modal-title" className="text-base font-bold text-[#231521]">
              {title}
            </h2>
            {subtitle && <p className="text-xs text-pink-700 mt-0.5">{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup struk"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-pink-700 hover:bg-pink-100/70 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div className="rounded-xl border border-dashed border-pink-200 bg-[#FFFBFD] p-4 space-y-3 text-sm">
            <div
              data-testid="receipt-kop-header"
              className="flex flex-col items-center text-center border-b border-dashed border-pink-200 pb-3 gap-2"
            >
              <BrandLogo
                logoUrl={settings.customLogoUrl}
                storeName={settings.storeName}
                size="md"
              />
              <div>
                <p className="font-display font-bold text-base text-[#231521]">
                  {settings.storeName}
                </p>
                {settings.address && (
                  <p className="text-xs text-slate-500 mt-0.5">{settings.address}</p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-2 gap-y-1.5 text-xs">
              <span className="text-slate-500">No. Order</span>
              <span className="text-right font-mono font-semibold text-slate-900">
                {order.orderNumber}
              </span>
              <span className="text-slate-500">Tanggal</span>
              <span className="text-right text-slate-800">{formatDateTime(order.createdAt)}</span>
              <span className="text-slate-500">Pemesan</span>
              <span className="text-right font-medium text-slate-900">{order.customerName}</span>
              <span className="text-slate-500">No. WhatsApp</span>
              <span className="text-right font-mono text-slate-800">
                {order.customerWhatsapp || '-'}
              </span>
              <span className="text-slate-500">Tipe &amp; Bayar</span>
              <span className="text-right text-slate-800">
                {order.orderType} · {order.paymentMethod}
              </span>
              <span className="text-slate-500">Status</span>
              <span className="text-right font-semibold text-pink-700">{order.status}</span>
            </div>

            {order.orderType === 'Antar ke Alamat' && order.deliveryAddress && (
              <div className="pt-2 border-t border-dashed border-pink-200 text-xs">
                <span className="text-slate-500 block mb-0.5">Alamat Pengiriman:</span>
                <span className="text-slate-800 font-medium">{order.deliveryAddress}</span>
              </div>
            )}

            <div className="pt-2 border-t border-dashed border-pink-200 space-y-2">
              {order.items.map((item, idx) => (
                <div key={`${item.productId}-${idx}`} className="flex items-start justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{item.name}</p>
                    <p className="text-slate-500 tabular-nums">
                      {item.quantity} x {formatRupiah(item.price)}
                    </p>
                  </div>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                    {formatRupiah(item.price * item.quantity)}
                  </span>
                </div>
              ))}
            </div>

            {order.notes && (
              <div className="pt-2 border-t border-dashed border-pink-200 text-xs">
                <span className="text-slate-500">Catatan: </span>
                <span className="text-slate-800">{order.notes}</span>
              </div>
            )}

            <div className="pt-3 border-t border-dashed border-pink-300 flex items-center justify-between">
              <span className="font-semibold text-slate-800">Total Pembayaran</span>
              <span className="font-mono font-bold text-base text-pink-700 tabular-nums">
                {formatRupiah(order.totalAmount)}
              </span>
            </div>
          </div>

          {order.orderType === 'Ambil di Tempat' && order.readyForPickupAt && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold text-emerald-800">
              <BellRing className="w-4 h-4 shrink-0" />
              <span>Pesanan ini sudah dikonfirmasi Siap Dijemput di kedai.</span>
            </div>
          )}

          {order.paymentMethod === 'QRIS' && (settings.qrisImageUrl || order.paymentProofUrl) && (
            <QrisPaymentSection
              qrisImageUrl={targetPhone === 'store' ? settings.qrisImageUrl : undefined}
              paymentProofUrl={order.paymentProofUrl}
              paymentProofUploadedAt={order.paymentProofUploadedAt}
              storeName={settings.storeName}
              orderNumber={order.orderNumber}
              compact
            />
          )}

          {!normalizedDestination && (
            <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">
              {targetPhone === 'store'
                ? 'Nomor WhatsApp kedai belum diatur admin. Gunakan tombol Salin Pesan WhatsApp di bawah atau Download PDF.'
                : 'Nomor WhatsApp pelanggan tidak diisi pada pesanan ini.'}
            </p>
          )}
        </div>

        <div className="px-5 py-4 border-t border-pink-100 bg-white flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => void downloadOrderReceiptPdf(order, settings)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-pink-200 bg-[#FDF2F8] text-sm font-semibold text-pink-700 hover:bg-pink-100 transition-colors"
          >
            <FileDown className="w-4 h-4" />
            <span>Download Struk (PDF)</span>
          </button>
          {normalizedDestination ? (
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors"
            >
              <MessageCircle className="w-4 h-4" />
              <span>
                {targetPhone === 'store' ? 'Kirim via WhatsApp Toko' : 'Kirim ke WA Pelanggan'}
              </span>
            </a>
          ) : (
            <button
              type="button"
              onClick={() => void handleCopyWaText()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#16A34A] hover:bg-[#15803D] text-white text-sm font-semibold transition-colors"
            >
              {copiedWa ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copiedWa ? 'Teks WA Tersalin' : 'Salin Pesan WhatsApp'}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
