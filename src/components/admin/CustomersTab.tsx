import { useMemo, useState } from 'react';
import {
  Award,
  MapPin,
  MessageCircle,
  Search,
  ShoppingBag,
  Trash2,
  User,
  Users,
} from 'lucide-react';
import type { CustomerAccount, Order, StoreSettings } from '../../types';
import { buildWhatsAppUrl, getStorefrontRewardStatus } from '../../utils/business';
import { formatRupiah, formatShortDate, normalizeWhatsAppNumber } from '../../utils/format';

interface CustomersTabProps {
  customers: CustomerAccount[];
  orders: Order[];
  settings: StoreSettings;
  onDeleteCustomer: (customerId: string) => void;
}

export function CustomersTab({
  customers,
  orders,
  settings,
  onDeleteCustomer,
}: CustomersTabProps) {
  const [search, setSearch] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const rewardStatus = useMemo(
    () => getStorefrontRewardStatus(orders, settings.rewardSettings),
    [orders, settings.rewardSettings]
  );

  const customerMetrics = useMemo(() => {
    const rows = customers.map((cust) => {
      const custPhone = normalizeWhatsAppNumber(cust.phone);
      const custName = cust.name.trim().toLowerCase();

      const matchedOrders = orders.filter((o) => {
        if (o.customerId && o.customerId === cust.id) return true;
        const ordPhone = normalizeWhatsAppNumber(o.customerWhatsapp);
        if (custPhone && ordPhone && custPhone === ordPhone) return true;
        return !ordPhone && o.customerName.trim().toLowerCase() === custName;
      });

      const completedOrders = matchedOrders.filter((o) => o.status === 'Selesai');
      const totalSpent = completedOrders.reduce((sum, o) => sum + o.totalAmount, 0);

      const rankEntry = rewardStatus.winners.find((w) => {
        if (w.customerKey === cust.id) return true;
        const wPhone = normalizeWhatsAppNumber(w.whatsapp);
        return Boolean(custPhone && wPhone && custPhone === wPhone);
      });

      return {
        customer: cust,
        orderCount: matchedOrders.length,
        completedCount: completedOrders.length,
        totalSpent,
        rewardRank: rankEntry?.rank ?? null,
      };
    });

    const q = search.trim().toLowerCase();
    if (!q) return rows;

    return rows.filter(
      ({ customer }) =>
        customer.name.toLowerCase().includes(q) ||
        (customer.username || '').toLowerCase().includes(q) ||
        customer.phone.toLowerCase().includes(q) ||
        customer.address.toLowerCase().includes(q)
    );
  }, [customers, orders, rewardStatus.winners, search]);

  const activeBuyersCount = useMemo(
    () => customerMetrics.filter((m) => m.orderCount > 0).length,
    [customerMetrics]
  );

  return (
    <div className="space-y-6">
      {/* KPI Ringkas */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-pink-100 bg-white/95 p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-[#FDF2F8] text-pink-600 flex items-center justify-center shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Total Akun Pelanggan</p>
            <p className="font-mono text-2xl font-extrabold text-[#231521] tabular-nums">
              {customers.length}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-pink-100 bg-white/95 p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Akun Pernah Bertransaksi</p>
            <p className="font-mono text-2xl font-extrabold text-[#231521] tabular-nums">
              {activeBuyersCount}
            </p>
          </div>
        </div>

        <div className="rounded-2xl border border-pink-100 bg-white/95 p-5 flex items-center gap-4">
          <div className="w-11 h-11 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
            <Award className="w-5 h-5" />
          </div>
          <div>
            <p className="text-xs text-slate-500">Kuota Pemenang Reward</p>
            <p className="font-mono text-2xl font-extrabold text-[#231521] tabular-nums">
              Top {settings.rewardSettings?.winnerCount || 3}
            </p>
          </div>
        </div>
      </div>

      {/* Pencarian */}
      <div className="rounded-2xl border border-pink-100 bg-white/95 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <label htmlFor="customers-search" className="sr-only">
            Cari akun pelanggan
          </label>
          <input
            id="customers-search"
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, username, no HP, atau alamat..."
            className="w-full pl-10 pr-3.5 py-2 rounded-xl border border-pink-200 text-sm focus:outline-none focus:ring-2 focus:ring-pink-500/25 focus:border-pink-500"
          />
        </div>
        <p className="text-xs text-slate-500 tabular-nums">
          Menampilkan <strong className="text-slate-900">{customerMetrics.length}</strong> dari{' '}
          <strong className="text-slate-900">{customers.length}</strong> akun terdaftar
        </p>
      </div>

      {/* Daftar Akun Pelanggan */}
      {customers.length === 0 ? (
        <div className="rounded-2xl border border-pink-100 bg-white/95 py-14 px-6 text-center space-y-2">
          <Users className="w-10 h-10 text-pink-400 mx-auto" />
          <p className="font-display font-bold text-base text-[#231521]">
            Belum ada pelanggan yang mendaftar akun
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Akun pelanggan yang mendaftar melalui menu Daftar Akun Baru akan otomatis tampil di
            halaman ini beserta username unik dan riwayat transaksinya.
          </p>
        </div>
      ) : customerMetrics.length === 0 ? (
        <div className="rounded-2xl border border-pink-100 bg-white/95 py-12 px-6 text-center space-y-1.5">
          <p className="font-display font-bold text-sm text-[#231521]">
            Pelanggan tidak ditemukan
          </p>
          <p className="text-xs text-slate-500">
            Tidak ada akun pelanggan yang cocok dengan kata kunci "{search}".
          </p>
        </div>
      ) : (
        <div className="rounded-2xl border border-pink-100 bg-white/95 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-pink-100 bg-[#FDF2F8]/80 text-xs font-semibold text-slate-600">
                  <th className="py-3 px-4">Pelanggan &amp; Username</th>
                  <th className="py-3 px-4">No. HP / WhatsApp</th>
                  <th className="py-3 px-4">Alamat Lengkap</th>
                  <th className="py-3 px-4 text-right">Order</th>
                  <th className="py-3 px-4 text-right">Belanja Selesai</th>
                  <th className="py-3 px-4">Terdaftar</th>
                  <th className="py-3 px-4 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-pink-100 text-sm">
                {customerMetrics.map(
                  ({ customer, orderCount, completedCount, totalSpent, rewardRank }) => (
                    <tr key={customer.id} className="hover:bg-[#FDF2F8]/40 transition-colors">
                      <td className="py-3.5 px-4">
                        <div className="flex items-center gap-3">
                          <div className="w-9 h-9 rounded-xl bg-[#FDF2F8] border border-pink-200 overflow-hidden flex items-center justify-center shrink-0">
                            {customer.avatarUrl ? (
                              <img
                                src={customer.avatarUrl}
                                alt={customer.name}
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <User className="w-4 h-4 text-pink-500" />
                            )}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-[#231521] truncate">
                              {customer.name}
                            </p>
                            <p className="text-[11px] font-mono text-pink-700 truncate">
                              @{customer.username}
                            </p>
                            {rewardRank && (
                              <p className="text-[11px] font-bold text-amber-700">
                                {rewardStatus.isOfficial
                                  ? `Pemenang Juara ${rewardRank}`
                                  : `Kandidat Juara ${rewardRank}`}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="py-3.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                        {customer.phone}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                        <span className="inline-flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-pink-400 shrink-0 mt-0.5" />
                          <span className="line-clamp-2">{customer.address}</span>
                        </span>
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-slate-700 whitespace-nowrap">
                        {orderCount}x ({completedCount} selesai)
                      </td>

                      <td className="py-3.5 px-4 text-right font-mono text-xs font-bold tabular-nums text-[#231521] whitespace-nowrap">
                        {formatRupiah(totalSpent)}
                      </td>

                      <td className="py-3.5 px-4 text-xs text-slate-500 whitespace-nowrap">
                        {formatShortDate(customer.createdAt)}
                      </td>

                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <a
                            href={buildWhatsAppUrl(
                              customer.phone,
                              `Halo Kak *${customer.name}*! Salam hangat dari *${settings.storeName}*.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Chat WhatsApp ${customer.name}`}
                            className="inline-flex items-center justify-center gap-1 w-8 h-8 sm:w-auto sm:h-auto sm:px-2.5 sm:py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Chat</span>
                          </a>

                          {confirmDeleteId === customer.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  onDeleteCustomer(customer.id);
                                  setConfirmDeleteId(null);
                                }}
                                className="px-2.5 py-1.5 rounded-xl bg-rose-600 text-white text-xs font-semibold"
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
                              onClick={() => setConfirmDeleteId(customer.id)}
                              aria-label={`Hapus akun ${customer.name}`}
                              className="w-8 h-8 rounded-xl inline-flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
