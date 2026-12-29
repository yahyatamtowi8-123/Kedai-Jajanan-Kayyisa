import { useMemo, useState } from 'react';
import {
  BellRing,
  Calendar,
  FileDown,
  FileText,
  Info,
  MessageCircle,
  Search,
  Trash2,
} from 'lucide-react';
import type { Order, OrderStatus, PeriodFilter, StoreSettings } from '../../types';
import { buildAdminWhatsAppOrderText, buildWhatsAppUrl, filterByPeriod } from '../../utils/business';
import {
  formatDateTime,
  formatRupiah,
  formatShortDate,
  toLocalDateKey,
} from '../../utils/format';
import { downloadOrdersReportPdf } from '../../utils/pdfReceipt';
import { QrisPaymentSection } from '../QrisPaymentSection';
import { ReceiptModal } from '../ReceiptModal';

interface OrdersTabProps {
  orders: Order[];
  settings: StoreSettings;
  onUpdateStatus: (orderId: string, nextStatus: OrderStatus) => void;
  onMarkReadyForPickup?: (orderId: string) => void;
  onDeleteOrder: (orderId: string) => void;
}

type StatusFilter = 'Semua' | OrderStatus;

const STATUS_TABS: StatusFilter[] = [
  'Semua',
  'Menunggu Konfirmasi',
  'Diproses',
  'Selesai',
  'Dibatalkan',
];

const DATE_PRESETS: Array<{ id: PeriodFilter; label: string }> = [
  { id: 'all', label: 'Semua Tanggal' },
  { id: 'today', label: 'Hari Ini' },
  { id: 'month', label: 'Bulan Ini' },
  { id: 'custom', label: 'Pilih Tanggal' },
];

export function OrdersTab({
  orders,
  settings,
  onUpdateStatus,
  onMarkReadyForPickup,
  onDeleteOrder,
}: OrdersTabProps) {
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('Semua');
  const [period, setPeriod] = useState<PeriodFilter>('all');
  const [customStart, setCustomStart] = useState(() => toLocalDateKey(new Date()));
  const [customEnd, setCustomEnd] = useState(() => toLocalDateKey(new Date()));
  const [search, setSearch] = useState('');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const dateFilteredOrders = useMemo(
    () =>
      filterByPeriod(orders, (o) => o.createdAt, period, {
        start: customStart,
        end: customEnd,
      }),
    [orders, period, customStart, customEnd]
  );

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...dateFilteredOrders]
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
      .filter((order) => {
        if (statusFilter !== 'Semua' && order.status !== statusFilter) return false;
        if (!q) return true;
        return (
          order.orderNumber.toLowerCase().includes(q) ||
          order.customerName.toLowerCase().includes(q) ||
          order.customerWhatsapp.includes(q)
        );
      });
  }, [dateFilteredOrders, statusFilter, search]);

  const filterSummaryText = useMemo(() => {
    const periodPart =
      period === 'today'
        ? `Hari Ini (${formatShortDate(toLocalDateKey(new Date()))})`
        : period === 'month'
        ? 'Bulan Ini'
        : period === 'custom'
        ? `${formatShortDate(customStart)} s.d. ${formatShortDate(customEnd)}`
        : 'Semua Waktu';
    return `Status: ${statusFilter} | Periode: ${periodPart}`;
  }, [period, customStart, customEnd, statusFilter]);

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-pink-200/80 bg-[#FDF2F8] px-4 py-3 flex items-start gap-2.5 text-xs text-[#4A2545]">
        <Info className="w-4 h-4 text-pink-600 shrink-0 mt-0.5" />
        <p>
          Hanya pesanan berstatus <strong>Selesai</strong> yang otomatis dihitung ke dalam laporan
          Omzet, Laba Bersih, grafik penjualan, dan Peringkat Pemesan.
        </p>
      </div>

      {/* Filter Status, Pencarian & Download PDF */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div
          role="tablist"
          aria-label="Filter status pesanan"
          className="flex flex-wrap items-center gap-1.5 p-1.5 rounded-2xl bg-white border border-pink-100"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab;
            const count =
              tab === 'Semua'
                ? dateFilteredOrders.length
                : dateFilteredOrders.filter((o) => o.status === tab).length;
            return (
              <button
                key={tab}
                role="tab"
                type="button"
                aria-selected={active}
                onClick={() => setStatusFilter(tab)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap ${
                  active
                    ? 'bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white'
                    : 'text-slate-600 hover:bg-[#FDF2F8] hover:text-pink-700'
                }`}
              >
                {tab === 'Menunggu Konfirmasi' ? 'Menunggu' : tab}{' '}
                <span className="font-mono tabular-nums opacity-85">({count})</span>
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-2 w-full lg:w-auto">
          <div className="relative flex-1 lg:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <label htmlFor="orders-search" className="sr-only">
              Cari nomor order atau nama pelanggan
            </label>
            <input
              id="orders-search"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari no. order atau pelanggan..."
              className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-pink-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/25"
            />
          </div>

          <button
            type="button"
            onClick={() => downloadOrdersReportPdf(filteredOrders, settings, filterSummaryText)}
            aria-label="Download PDF Daftar Pesanan"
            className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 transition-colors shrink-0 whitespace-nowrap"
          >
            <FileDown className="w-4 h-4" />
            <span className="hidden sm:inline">Download PDF</span>
          </button>
        </div>
      </div>

      {/* Filter Tanggal */}
      <div className="rounded-2xl border border-pink-100 bg-white p-3.5 flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 mr-1">
            <Calendar className="w-3.5 h-3.5 text-pink-600" />
            <span>Filter Tanggal:</span>
          </span>
          {DATE_PRESETS.map((preset) => (
            <button
              key={preset.id}
              type="button"
              onClick={() => setPeriod(preset.id)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors whitespace-nowrap ${
                period === preset.id
                  ? 'bg-[#FDF2F8] text-pink-700 border border-pink-300'
                  : 'text-slate-600 hover:bg-slate-50 border border-transparent'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>

        {period === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <label htmlFor="orders-date-start" className="text-slate-500">
              Dari
            </label>
            <input
              id="orders-date-start"
              type="date"
              value={customStart}
              onChange={(e) => setCustomStart(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-pink-200 font-mono text-xs"
            />
            <label htmlFor="orders-date-end" className="text-slate-500">
              Sampai
            </label>
            <input
              id="orders-date-end"
              type="date"
              value={customEnd}
              onChange={(e) => setCustomEnd(e.target.value)}
              className="px-3 py-1.5 rounded-xl border border-pink-200 font-mono text-xs"
            />
          </div>
        )}
      </div>

      {/* Daftar Pesanan */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-2xl border border-pink-100 bg-white py-12 px-6 text-center space-y-2">
          <p className="font-display font-bold text-base text-[#231521]">
            Tidak ada pesanan yang cocok
          </p>
          <p className="text-xs text-slate-500">
            Ubah filter status, rentang tanggal, atau kata kunci pencarian untuk melihat pesanan
            lain.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const statusClass =
              order.status === 'Selesai'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : order.status === 'Diproses'
                ? 'border-pink-200 bg-[#FDF2F8] text-pink-800'
                : order.status === 'Dibatalkan'
                ? 'border-rose-200 bg-rose-50 text-rose-800'
                : 'border-amber-200 bg-amber-50 text-amber-800';

            const waGreeting = buildAdminWhatsAppOrderText(order, settings);

            return (
              <article
                key={order.id}
                className="rounded-2xl border border-pink-100 bg-white p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-mono font-bold text-pink-700">
                      {order.orderNumber}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-500">{formatDateTime(order.createdAt)}</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-medium text-slate-700">{order.source}</span>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600">
                      {order.orderType} ({order.paymentMethod})
                    </span>
                  </div>

                  <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
                    <h3 className="font-display text-base font-bold text-[#231521]">
                      {order.customerName}
                    </h3>
                    {order.customerWhatsapp && (
                      <span className="text-xs font-mono text-slate-500">
                        {order.customerWhatsapp}
                      </span>
                    )}
                  </div>

                  <p className="text-xs text-slate-600">
                    {order.items
                      .map((item) => `${item.quantity}x ${item.name}`)
                      .join(', ')}
                  </p>

                  {order.deliveryAddress && (
                    <p className="text-xs text-slate-500">
                      Alamat: <span className="text-slate-700">{order.deliveryAddress}</span>
                    </p>
                  )}
                  {order.notes && (
                    <p className="text-xs text-slate-500">
                      Catatan: <span className="text-slate-700">{order.notes}</span>
                    </p>
                  )}

                  {order.orderType === 'Ambil di Tempat' && order.readyForPickupAt && (
                    <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800">
                      <BellRing className="w-3.5 h-3.5" />
                      <span>
                        Siap Dijemput · {formatDateTime(order.readyForPickupAt)}
                      </span>
                    </div>
                  )}

                  {order.paymentMethod === 'QRIS' && order.paymentProofUrl && (
                    <div className="pt-1 max-w-md">
                      <QrisPaymentSection
                        paymentProofUrl={order.paymentProofUrl}
                        paymentProofUploadedAt={order.paymentProofUploadedAt}
                        storeName={settings.storeName}
                        orderNumber={order.orderNumber}
                        compact
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between lg:justify-end gap-3 pt-3 lg:pt-0 border-t lg:border-t-0 border-pink-50 shrink-0">
                  <div className="text-left lg:text-right mr-1">
                    <p className="text-[11px] text-slate-500">Total</p>
                    <p className="font-mono text-base font-bold text-[#231521] tabular-nums">
                      {formatRupiah(order.totalAmount)}
                    </p>
                  </div>

                  {order.orderType === 'Ambil di Tempat' &&
                    order.status !== 'Dibatalkan' &&
                    onMarkReadyForPickup && (
                      <button
                        type="button"
                        onClick={() => onMarkReadyForPickup(order.id)}
                        data-testid={`ready-pickup-btn-${order.id}`}
                        className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-all whitespace-nowrap ${
                          order.readyForPickupAt
                            ? 'border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                            : 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700 shadow-xs'
                        }`}
                      >
                        <BellRing className="w-3.5 h-3.5" />
                        <span>{order.readyForPickupAt ? 'Panggil Lagi' : 'Siap Dijemput'}</span>
                      </button>
                    )}

                  <div>
                    <label htmlFor={`status-${order.id}`} className="sr-only">
                      Ubah status pesanan {order.orderNumber}
                    </label>
                    <select
                      id={`status-${order.id}`}
                      value={order.status}
                      onChange={(e) =>
                        onUpdateStatus(order.id, e.target.value as OrderStatus)
                      }
                      className={`px-3 py-2 rounded-xl border text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-pink-500/30 ${statusClass}`}
                    >
                      <option value="Menunggu Konfirmasi">Menunggu Konfirmasi</option>
                      <option value="Diproses">Diproses</option>
                      <option value="Selesai">Selesai</option>
                      <option value="Dibatalkan">Dibatalkan</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(order)}
                      aria-label={`Lihat struk ${order.orderNumber}`}
                      title="Lihat Struk"
                      className="w-9 h-9 rounded-xl border border-pink-200 flex items-center justify-center text-pink-700 hover:bg-[#FDF2F8] transition-colors"
                    >
                      <FileText className="w-4 h-4" />
                    </button>

                    {order.customerWhatsapp && (
                      <a
                        href={buildWhatsAppUrl(order.customerWhatsapp, waGreeting)}
                        target="_blank"
                        rel="noopener noreferrer"
                        aria-label={`Hubungi ${order.customerName} via WhatsApp`}
                        title="Hubungi via WhatsApp"
                        className="w-9 h-9 rounded-xl border border-emerald-200 bg-emerald-50 flex items-center justify-center text-emerald-700 hover:bg-emerald-100 transition-colors"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                    )}

                    {confirmDeleteId === order.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteOrder(order.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700"
                        >
                          Hapus
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 rounded-xl bg-slate-100 text-slate-600 text-xs font-medium"
                        >
                          Batal
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(order.id)}
                        aria-label={`Hapus pesanan ${order.orderNumber}`}
                        title="Hapus Pesanan"
                        className="w-9 h-9 rounded-xl border border-slate-200 flex items-center justify-center text-slate-400 hover:text-rose-600 hover:border-rose-200 hover:bg-rose-50 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <ReceiptModal
        order={
          selectedOrder
            ? orders.find((o) => o.id === selectedOrder.id) || selectedOrder
            : null
        }
        settings={settings}
        title="Detail Struk Pesanan"
        targetPhone="customer"
        onClose={() => setSelectedOrder(null)}
      />
    </div>
  );
}
