import { useMemo, useState } from 'react';
import {
  ArrowRight,
  Banknote,
  Clock,
  ShoppingBag,
  TrendingUp,
} from 'lucide-react';
import type { Expense, Order } from '../../types';
import {
  calculateFinancialSummary,
  calculateSevenDaySales,
  filterByPeriod,
} from '../../utils/business';
import { formatDateTime, formatRupiah } from '../../utils/format';
import type { AdminTabId } from './AdminLayout';

interface DashboardTabProps {
  orders: Order[];
  expenses: Expense[];
  onNavigateTab: (tab: AdminTabId) => void;
}

export function DashboardTab({ orders, expenses, onNavigateTab }: DashboardTabProps) {
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null);

  const todaySummary = useMemo(() => {
    const todayOrders = filterByPeriod(orders, (o) => o.createdAt, 'today');
    const todayExpenses = filterByPeriod(expenses, (e) => e.date, 'today');
    return calculateFinancialSummary(todayOrders, todayExpenses);
  }, [orders, expenses]);

  const allSummary = useMemo(
    () => calculateFinancialSummary(orders, expenses),
    [orders, expenses]
  );

  const pendingCount = useMemo(
    () => orders.filter((o) => o.status === 'Menunggu Konfirmasi').length,
    [orders]
  );

  const todayOrderCount = useMemo(
    () => filterByPeriod(orders, (o) => o.createdAt, 'today').length,
    [orders]
  );

  const sevenDayData = useMemo(() => calculateSevenDaySales(orders), [orders]);
  const maxOmzet = useMemo(
    () => Math.max(10000, ...sevenDayData.map((d) => d.omzet)),
    [sevenDayData]
  );

  const recentOrders = useMemo(
    () =>
      [...orders]
        .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1))
        .slice(0, 5),
    [orders]
  );

  const activePoint =
    sevenDayData.find((p) => p.dateKey === hoveredDayKey) ||
    sevenDayData[sevenDayData.length - 1];

  return (
    <div className="space-y-6">
      {/* 4 Kartu Ringkasan KPI */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Total Pesanan</span>
            <ShoppingBag className="w-4 h-4 text-pink-600" />
          </div>
          <p className="font-mono text-2xl font-bold text-[#231521] tabular-nums">
            {orders.length}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            {todayOrderCount} pesanan masuk hari ini
          </p>
        </div>

        <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pesanan Baru (Pending)</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {pendingCount}
          </p>
          <p className="text-xs text-slate-500">
            Menunggu konfirmasi admin
          </p>
        </div>

        <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Omzet Hari Ini</span>
            <Banknote className="w-4 h-4 text-pink-600" />
          </div>
          <p className="font-mono text-2xl font-bold text-pink-700 tabular-nums">
            {formatRupiah(todaySummary.totalOmzet)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            Total keseluruhan: {formatRupiah(allSummary.totalOmzet)}
          </p>
        </div>

        <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Laba Bersih Hari Ini</span>
            <TrendingUp className="w-4 h-4 text-emerald-600" />
          </div>
          <p
            className={`font-mono text-2xl font-bold tabular-nums ${
              todaySummary.labaBersih >= 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {formatRupiah(todaySummary.labaBersih)}
          </p>
          <p className="text-xs text-slate-500 tabular-nums">
            Total keseluruhan: {formatRupiah(allSummary.labaBersih)}
          </p>
        </div>
      </div>

      {/* Grafik Tren 7 Hari Terakhir + 5 Pesanan Terbaru */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Grafik Batang 7 Hari */}
        <section className="xl:col-span-7 rounded-2xl border border-pink-100 bg-white p-5 sm:p-6 flex flex-col justify-between gap-5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#231521]">
                Tren Penjualan 7 Hari Terakhir
              </h2>
              <p className="text-xs text-slate-500">
                Menghitung transaksi berstatus Selesai
              </p>
            </div>
            {activePoint && (
              <div className="rounded-xl bg-[#FDF2F8] border border-pink-100 px-3.5 py-2 text-xs">
                <span className="font-semibold text-pink-800">{activePoint.label}</span>
                <span className="mx-1.5 text-pink-300">·</span>
                <span className="font-mono font-bold text-[#231521] tabular-nums">
                  {formatRupiah(activePoint.omzet)}
                </span>
                <span className="mx-1.5 text-pink-300">·</span>
                <span className="text-slate-600 tabular-nums">
                  {activePoint.orderCount} order
                </span>
              </div>
            )}
          </div>

          <div className="h-56 flex items-end justify-between gap-2 sm:gap-3 pt-4 border-b border-pink-100 pb-3">
            {sevenDayData.map((point) => {
              const heightPct = Math.max(6, Math.round((point.omzet / maxOmzet) * 100));
              const isSelected = activePoint?.dateKey === point.dateKey;
              return (
                <button
                  key={point.dateKey}
                  type="button"
                  onMouseEnter={() => setHoveredDayKey(point.dateKey)}
                  onFocus={() => setHoveredDayKey(point.dateKey)}
                  onClick={() => setHoveredDayKey(point.dateKey)}
                  aria-label={`${point.label}: ${formatRupiah(point.omzet)} (${point.orderCount} pesanan)`}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-2 group focus:outline-none"
                >
                  <span
                    className={`text-[11px] font-mono font-semibold tabular-nums transition-colors ${
                      isSelected
                        ? 'text-pink-700'
                        : 'text-slate-400 group-hover:text-pink-700'
                    }`}
                  >
                    {point.omzet > 0 ? `${Math.round(point.omzet / 1000)}rb` : '0'}
                  </span>
                  <div className="w-full max-w-[44px] flex-1 flex items-end">
                    <div
                      style={{ height: `${point.omzet === 0 ? 5 : heightPct}%` }}
                      className={`w-full rounded-t-xl transition-all duration-200 ${
                        point.omzet === 0
                          ? 'bg-pink-100'
                          : isSelected
                          ? 'bg-gradient-to-t from-[#EC4899] to-[#FF1493]'
                          : 'bg-pink-300 group-hover:bg-pink-500'
                      }`}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-7 gap-2 text-center">
            {sevenDayData.map((point) => (
              <span
                key={point.dateKey}
                className="text-[11px] font-medium text-slate-500 truncate tabular-nums"
              >
                {point.label.split(' ')[0]}
              </span>
            ))}
          </div>
        </section>

        {/* 5 Pesanan Terbaru */}
        <section className="xl:col-span-5 rounded-2xl border border-pink-100 bg-white p-5 sm:p-6 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-[#231521]">
                5 Pesanan Terbaru
              </h2>
              <p className="text-xs text-slate-500">Order online &amp; kasir terbaru</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-pink-700 hover:text-pink-900 whitespace-nowrap"
            >
              <span>Kelola Semua</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Belum ada pesanan masuk.
            </p>
          ) : (
            <ul className="divide-y divide-pink-100">
              {recentOrders.map((order) => {
                const statusColor =
                  order.status === 'Selesai'
                    ? 'text-emerald-700'
                    : order.status === 'Diproses'
                    ? 'text-pink-700'
                    : order.status === 'Dibatalkan'
                    ? 'text-rose-600'
                    : 'text-amber-700';
                return (
                  <li key={order.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900 truncate">
                        {order.customerName}
                      </p>
                      <p className="text-xs text-slate-500 truncate tabular-nums">
                        <span className="font-mono">{order.orderNumber}</span> ·{' '}
                        {formatDateTime(order.createdAt)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono text-sm font-bold text-[#231521] tabular-nums">
                        {formatRupiah(order.totalAmount)}
                      </p>
                      <p className={`text-xs font-semibold ${statusColor}`}>{order.status}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
