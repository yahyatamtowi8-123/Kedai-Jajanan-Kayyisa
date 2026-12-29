import { useMemo, useState } from 'react';
import { BellRing, ClipboardList, FileText, ShoppingBag, X } from 'lucide-react';
import type {
  CustomerAccount,
  Order,
  OrderStatus,
  Product,
  StoreSettings,
} from '../types';
import { formatDateTime, formatRupiah } from '../utils/format';
import { OrderEditBar } from './OrderEditBar';
import { QrisPaymentSection } from './QrisPaymentSection';

interface CustomerOrdersModalProps {
  isOpen: boolean;
  orders: Order[];
  products: Product[];
  settings: StoreSettings;
  loggedInCustomer: CustomerAccount | null;
  onClose: () => void;
  onUpdateOrder: (orderId: string, updatedOrder: Order) => void;
  onUpdatePaymentProof?: (orderId: string, proofUrl: string, uploadedAt?: string) => void;
  onSelectReceipt: (order: Order) => void;
}

const STATUS_BADGE_CLASS: Record<OrderStatus, string> = {
  'Menunggu Konfirmasi': 'bg-amber-100 text-amber-800 border-amber-200',
  Diproses: 'bg-sky-100 text-sky-800 border-sky-200',
  Selesai: 'bg-emerald-100 text-emerald-800 border-emerald-200',
  Dibatalkan: 'bg-rose-100 text-rose-800 border-rose-200',
};

type OrderFilter = 'Semua' | OrderStatus;

export function CustomerOrdersModal({
  isOpen,
  orders,
  products,
  settings,
  loggedInCustomer,
  onClose,
  onUpdateOrder,
  onUpdatePaymentProof,
  onSelectReceipt,
}: CustomerOrdersModalProps) {
  const [filter, setFilter] = useState<OrderFilter>('Semua');

  const filteredOrders = useMemo(() => {
    if (filter === 'Semua') return orders;
    return orders.filter((o) => o.status === filter);
  }, [orders, filter]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="my-orders-modal-title"
      data-testid="customer-orders-modal"
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white border border-pink-100 shadow-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-4 sm:px-5 py-3.5 border-b border-pink-100 bg-[#FDF2F8] shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white flex items-center justify-center shrink-0">
              <ClipboardList className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2
                id="my-orders-modal-title"
                className="font-display text-base font-bold text-[#231521] truncate"
              >
                Pesanan Saya
              </h2>
              <p className="text-xs text-pink-700 truncate">
                {loggedInCustomer
                  ? `${loggedInCustomer.name} · ${settings.storeName}`
                  : `Riwayat pesanan perangkat ini · ${settings.storeName}`}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup Pesanan Saya"
            className="w-9 h-9 rounded-xl flex items-center justify-center text-slate-500 hover:text-pink-700 hover:bg-pink-100/70 transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Filter Status */}
        <div className="px-4 sm:px-5 py-2.5 border-b border-pink-100 bg-white flex items-center gap-1.5 overflow-x-auto shrink-0">
          {(['Semua', 'Menunggu Konfirmasi', 'Diproses', 'Selesai'] as OrderFilter[]).map(
            (st) => {
              const count =
                st === 'Semua'
                  ? orders.length
                  : orders.filter((o) => o.status === st).length;
              const active = filter === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => setFilter(st)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${
                    active
                      ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white shadow-xs'
                      : 'bg-[#FDF2F8] text-slate-600 hover:text-pink-700'
                  }`}
                >
                  {st} ({count})
                </button>
              );
            }
          )}
        </div>

        {/* Daftar Pesanan */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-3 bg-[#FFFBFD]">
          {filteredOrders.length === 0 ? (
            <div className="rounded-2xl border border-pink-100 bg-white py-12 px-4 text-center space-y-2.5">
              <ShoppingBag className="w-10 h-10 text-pink-300 mx-auto" />
              <p className="font-display text-sm font-bold text-[#231521]">
                {orders.length === 0
                  ? 'Belum ada pesanan aktif'
                  : `Tidak ada pesanan dengan status "${filter}"`}
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Pilih jajanan favoritmu dari etalase untuk membuat pesanan pertama!
              </p>
              <button
                type="button"
                onClick={onClose}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold"
              >
                Kembali ke Etalase
              </button>
            </div>
          ) : (
            filteredOrders.map((ord) => (
              <article
                key={ord.id}
                data-testid={`my-order-card-${ord.id}`}
                className="rounded-2xl border border-pink-100 bg-white p-4 shadow-xs space-y-2.5"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-pink-700">
                        {ord.orderNumber}
                      </span>
                      <span
                        className={`inline-flex items-center px-2 py-0.5 rounded-lg border text-[11px] font-semibold ${
                          STATUS_BADGE_CLASS[ord.status]
                        }`}
                      >
                        {ord.status}
                      </span>
                      {ord.orderType === 'Ambil di Tempat' && ord.readyForPickupAt && (
                        <span
                          data-testid={`pickup-ready-badge-${ord.id}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[11px] font-bold"
                        >
                          <BellRing className="w-3 h-3" />
                          <span>Siap Dijemput</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      {formatDateTime(ord.createdAt)} · {ord.orderType} · {ord.paymentMethod}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="font-mono text-sm font-extrabold text-[#231521] tabular-nums">
                      {formatRupiah(ord.totalAmount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => onSelectReceipt(ord)}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-pink-700 hover:underline mt-0.5"
                    >
                      <FileText className="w-3 h-3" />
                      <span>Lihat / Download Struk</span>
                    </button>
                  </div>
                </div>

                <ul className="rounded-xl bg-[#FDF2F8]/60 border border-pink-100 px-3 py-2 space-y-1 text-xs text-slate-700">
                  {ord.items.map((item, idx) => (
                    <li
                      key={`${ord.id}-item-${idx}`}
                      className="flex items-center justify-between gap-2"
                    >
                      <span className="truncate">
                        {item.quantity}x {item.name}
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                        {formatRupiah(item.price * item.quantity)}
                      </span>
                    </li>
                  ))}
                </ul>

                {ord.orderType === 'Antar ke Alamat' && ord.deliveryAddress && (
                  <p className="text-[11px] text-slate-600">
                    <strong>Alamat Antar:</strong> {ord.deliveryAddress}
                  </p>
                )}
                {ord.notes && (
                  <p className="text-[11px] text-slate-600">
                    <strong>Catatan:</strong> {ord.notes}
                  </p>
                )}

                {ord.paymentMethod === 'QRIS' && (
                  <QrisPaymentSection
                    qrisImageUrl={settings.qrisImageUrl}
                    paymentProofUrl={ord.paymentProofUrl}
                    paymentProofUploadedAt={ord.paymentProofUploadedAt}
                    storeName={settings.storeName}
                    orderNumber={ord.orderNumber}
                    allowUploadProof={Boolean(onUpdatePaymentProof) && ord.status !== 'Dibatalkan'}
                    compact
                    onChangeProof={
                      onUpdatePaymentProof
                        ? (nextUrl, uploadedAt) =>
                            onUpdatePaymentProof(ord.id, nextUrl, uploadedAt)
                        : undefined
                    }
                  />
                )}

                <OrderEditBar
                  order={ord}
                  products={products}
                  onSaveEditedOrder={onUpdateOrder}
                />
              </article>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
