import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  ArrowRight,
  Banknote,
  Bell,
  BellRing,
  CheckCircle2,
  Clock,
  Music2,
  RotateCcw,
  ShoppingBag,
  Smartphone,
  TrendingUp,
  Upload,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Expense, Order, OrderStatus } from '../../types';
import {
  calculateFinancialSummary,
  calculateSevenDaySales,
  filterByPeriod,
} from '../../utils/business';
import {
  clearCustomNotificationTone,
  formatAudioFileSize,
  getCustomNotificationToneMeta,
  getDeviceNotificationPermission,
  isDeviceNotificationEnabled,
  preloadCustomNotificationToneUrl,
  registerNotificationServiceWorker,
  requestDeviceNotificationPermission,
  saveCustomNotificationTone,
  sendDeviceOrderNotification,
  setDeviceNotificationEnabled,
  type CustomNotificationToneMeta,
  type DeviceNotificationPermissionState,
} from '../../utils/deviceNotifications';
import { formatDateTime, formatRupiah } from '../../utils/format';
import { getDashboardOrderAlerts } from '../../utils/syncStatus';
import {
  isNotificationSoundMuted,
  playOrderNotificationSound,
  setNotificationSoundMuted,
} from '../../utils/voice';
import type { AdminTabId } from './AdminLayout';

interface DashboardTabProps {
  orders: Order[];
  expenses: Expense[];
  onNavigateTab: (tab: AdminTabId) => void;
  onUpdateOrderStatus?: (orderId: string, nextStatus: OrderStatus) => void;
}

export function DashboardTab({
  orders,
  expenses,
  onNavigateTab,
  onUpdateOrderStatus,
}: DashboardTabProps) {
  const [hoveredDayKey, setHoveredDayKey] = useState<string | null>(null);
  const [notifMuted, setNotifMuted] = useState<boolean>(() =>
    isNotificationSoundMuted()
  );
  const [devicePermission, setDevicePermission] =
    useState<DeviceNotificationPermissionState>(() => getDeviceNotificationPermission());
  const [deviceNotifEnabled, setDeviceNotifEnabled] = useState<boolean>(() =>
    isDeviceNotificationEnabled()
  );
  const [customToneMeta, setCustomToneMeta] =
    useState<CustomNotificationToneMeta | null>(() => getCustomNotificationToneMeta());
  const [notifFeedback, setNotifFeedback] = useState<{
    type: 'ok' | 'err';
    text: string;
  } | null>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    void preloadCustomNotificationToneUrl();
    if (getDeviceNotificationPermission() === 'granted') {
      void registerNotificationServiceWorker();
    }
  }, []);

  const todaySummary = useMemo(() => {
    const todayOrders = filterByPeriod(orders, (o) => o.createdAt, 'today');
    const todayExpenses = filterByPeriod(expenses, (e) => e.date, 'today');
    return calculateFinancialSummary(todayOrders, todayExpenses);
  }, [orders, expenses]);

  const allSummary = useMemo(
    () => calculateFinancialSummary(orders, expenses),
    [orders, expenses]
  );

  const alerts = useMemo(() => getDashboardOrderAlerts(orders), [orders]);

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

  const handleToggleNotifSound = () => {
    const nextMuted = !notifMuted;
    setNotifMuted(nextMuted);
    setNotificationSoundMuted(nextMuted);
    if (!nextMuted) {
      playOrderNotificationSound({
        force: true,
        orderCount: alerts.unconfirmedCount || 1,
        latestOrderNumber: alerts.unconfirmedOrders[0]?.orderNumber,
      });
    }
  };

  const handleTestNotifSound = async () => {
    const sampleOrder = alerts.unconfirmedOrders[0];
    playOrderNotificationSound({
      force: true,
      orderCount: alerts.unconfirmedCount || 1,
      latestOrderNumber: sampleOrder?.orderNumber,
    });
    if (devicePermission === 'granted' && deviceNotifEnabled) {
      await sendDeviceOrderNotification(
        {
          title: 'Tes Notifikasi Pesanan — Kedai Jajanan Kayyisa',
          body: sampleOrder
            ? `${sampleOrder.orderNumber} · ${sampleOrder.customerName} (${formatRupiah(sampleOrder.totalAmount)})`
            : 'Nada keras & notifikasi perangkat aktif siap menerima pesanan baru.',
          orderNumber: sampleOrder?.orderNumber || 'TES-ORDER',
          tag: 'kayyisa-test-alert',
        },
        { force: true }
      );
    }
  };

  const handleConnectDeviceNotif = async () => {
    setNotifFeedback(null);
    if (devicePermission === 'granted') {
      const nextEnabled = !deviceNotifEnabled;
      setDeviceNotifEnabled(nextEnabled);
      setDeviceNotificationEnabled(nextEnabled);
      if (nextEnabled) {
        await sendDeviceOrderNotification(
          {
            title: 'Notifikasi Device Diaktifkan',
            body: 'Pesanan baru yang masuk akan muncul langsung di perangkat Anda.',
            tag: 'kayyisa-device-connected',
          },
          { force: true }
        );
      }
      setNotifFeedback({
        type: 'ok',
        text: nextEnabled
          ? 'Notifikasi device diaktifkan.'
          : 'Notifikasi popup device dijeda sementara (nada dashboard tetap tersedia).',
      });
      return;
    }

    const res = await requestDeviceNotificationPermission();
    setDevicePermission(res.permission);
    setDeviceNotifEnabled(res.enabled);
    setNotifFeedback({
      type: res.enabled ? 'ok' : 'err',
      text: res.message,
    });
    if (res.enabled) {
      await sendDeviceOrderNotification(
        {
          title: 'Kedai Jajanan Kayyisa Terhubung',
          body: 'Notifikasi pesanan masuk kini aktif di perangkat Anda.',
          tag: 'kayyisa-device-connected',
        },
        { force: true }
      );
    }
  };

  const handleUploadCustomTone = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setNotifFeedback(null);

    const res = await saveCustomNotificationTone(file);
    if (!res.ok) {
      setNotifFeedback({ type: 'err', text: res.error });
      return;
    }
    setCustomToneMeta(res.meta);
    setNotifMuted(false);
    setNotificationSoundMuted(false);
    setNotifFeedback({
      type: 'ok',
      text: `Nada notifikasi "${res.meta.fileName}" (${formatAudioFileSize(res.meta.sizeBytes)}) berhasil disimpan dan langsung aktif.`,
    });
    playOrderNotificationSound({
      force: true,
      orderCount: alerts.unconfirmedCount || 1,
      latestOrderNumber: alerts.unconfirmedOrders[0]?.orderNumber,
    });
  };

  const handleResetDefaultTone = async () => {
    await clearCustomNotificationTone();
    setCustomToneMeta(null);
    setNotifMuted(false);
    setNotificationSoundMuted(false);
    setNotifFeedback({
      type: 'ok',
      text: 'Kembali ke nada bawaan keras & heboh ala Gojek.',
    });
    playOrderNotificationSound({
      force: true,
      orderCount: alerts.unconfirmedCount || 1,
      latestOrderNumber: alerts.unconfirmedOrders[0]?.orderNumber,
    });
  };

  return (
    <div className="space-y-6">
      {/* Bilah Notifikasi Realtime Pesanan Masuk & Belum Dikonfirmasi */}
      <section
        aria-label="Notifikasi Pesanan Masuk"
        data-testid="admin-notification-bar"
        className={`rounded-2xl border p-4 sm:p-5 transition-all ${
          alerts.unconfirmedCount > 0
            ? 'border-pink-300 bg-gradient-to-r from-[#FDF2F8] via-white to-amber-50/70 shadow-sm shadow-pink-500/10'
            : 'border-pink-100 bg-white'
        }`}
      >
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3 min-w-0">
            <div
              className={`relative w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                alerts.unconfirmedCount > 0
                  ? 'bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white shadow-sm'
                  : 'bg-[#FDF2F8] text-pink-600'
              }`}
            >
              {alerts.unconfirmedCount > 0 ? (
                <BellRing className="w-5 h-5" />
              ) : (
                <Bell className="w-5 h-5" />
              )}
              {alerts.unconfirmedCount > 0 && (
                <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-400 border-2 border-white animate-ping" />
              )}
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="font-display text-sm sm:text-base font-bold text-[#231521]">
                  Notifikasi Pesanan Masuk
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Realtime
                </span>
              </div>
              <p className="text-xs text-slate-600 mt-0.5 tabular-nums">
                <strong className="text-amber-700">
                  {alerts.unconfirmedCount} belum dikonfirmasi
                </strong>
                {' · '}
                <span>{alerts.todayIncomingCount} pesanan masuk hari ini</span>
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleNotifSound}
              aria-label={
                notifMuted
                  ? 'Aktifkan nada notifikasi'
                  : 'Bisukan nada notifikasi'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                notifMuted
                  ? 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
                  : 'border-pink-200 bg-white text-pink-700 hover:bg-[#FDF2F8]'
              }`}
            >
              {notifMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span>{notifMuted ? 'Nada Dibisukan' : 'Nada Aktif'}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleTestNotifSound()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-pink-200 bg-[#FDF2F8] text-pink-700 text-xs font-semibold hover:bg-pink-100 transition-colors"
            >
              <BellRing className="w-3.5 h-3.5" />
              <span>Tes Nada</span>
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab('orders')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold shadow-xs hover:brightness-105 transition-all"
            >
              <span>Buka Pesanan</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        {/* Baris Kontrol Notifikasi Device & Upload Nada Custom */}
        <div className="mt-3.5 pt-3.5 border-t border-pink-100 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          {/* Koneksi Notifikasi Perangkat */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <button
              type="button"
              data-testid="device-notif-connect-btn"
              disabled={devicePermission === 'unsupported'}
              onClick={() => void handleConnectDeviceNotif()}
              className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border text-xs font-semibold transition-colors disabled:opacity-50 ${
                devicePermission === 'granted' && deviceNotifEnabled
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  : devicePermission === 'denied'
                    ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                    : 'border-pink-200 bg-white text-pink-700 hover:bg-[#FDF2F8]'
              }`}
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>
                {devicePermission === 'unsupported'
                  ? 'Notifikasi Device Tidak Didukung'
                  : devicePermission === 'granted'
                    ? deviceNotifEnabled
                      ? 'Notifikasi Device: Terhubung'
                      : 'Notifikasi Device: Dijeda'
                    : devicePermission === 'denied'
                      ? 'Izin Notifikasi Diblokir'
                      : 'Hubungkan Notifikasi Device'}
              </span>
            </button>
          </div>

          {/* Pilihan & Upload Nada Notifikasi */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span
              data-testid="active-tone-label"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#FDF2F8] border border-pink-100 text-[11px] font-medium text-slate-700 max-w-full"
            >
              <Music2 className="w-3.5 h-3.5 text-pink-600 shrink-0" />
              <span className="truncate">
                {customToneMeta
                  ? `Nada Custom: ${customToneMeta.fileName} (${formatAudioFileSize(customToneMeta.sizeBytes)})`
                  : 'Nada Bawaan: Keras & Heboh (ala Gojek)'}
              </span>
            </span>

            <input
              ref={audioInputRef}
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
              onChange={(e) => void handleUploadCustomTone(e)}
              aria-label="Upload file nada notifikasi dari perangkat"
              className="sr-only"
            />
            <button
              type="button"
              data-testid="upload-custom-tone-btn"
              onClick={() => audioInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors"
            >
              <Upload className="w-3.5 h-3.5 shrink-0" />
              <span>Upload Nada</span>
            </button>

            {customToneMeta && (
              <button
                type="button"
                data-testid="reset-default-tone-btn"
                onClick={() => void handleResetDefaultTone()}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                <span>Pakai Bawaan Gojek</span>
              </button>
            )}
          </div>
        </div>

        {notifFeedback && (
          <div
            role={notifFeedback.type === 'err' ? 'alert' : 'status'}
            className={`mt-3 rounded-xl border px-3 py-2 text-xs font-medium ${
              notifFeedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : 'border-rose-200 bg-rose-50 text-rose-700'
            }`}
          >
            {notifFeedback.text}
          </div>
        )}

        {/* Daftar Pesanan Masuk yang Belum Dikonfirmasi */}
        {alerts.unconfirmedCount > 0 ? (
          <ul
            data-testid="unconfirmed-orders-list"
            className="mt-3.5 grid grid-cols-1 md:grid-cols-2 gap-2.5"
          >
            {alerts.unconfirmedOrders.slice(0, 4).map((order) => (
              <li
                key={order.id}
                className="rounded-xl border border-amber-200 bg-white p-3 flex items-center justify-between gap-3 shadow-2xs"
              >
                <div className="min-w-0 space-y-0.5">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <span className="font-mono text-xs font-bold text-pink-700">
                      {order.orderNumber}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-amber-100 text-amber-800 text-[10px] font-bold">
                      Belum Dikonfirmasi
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-pink-50 text-pink-700 text-[10px] font-semibold">
                      {order.source}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#231521] truncate">
                    {order.customerName}
                  </p>
                  <p className="text-xs text-slate-500 tabular-nums truncate">
                    {order.items.reduce((sum, it) => sum + it.quantity, 0)} item ·{' '}
                    <span className="font-mono font-semibold text-[#231521]">
                      {formatRupiah(order.totalAmount)}
                    </span>{' '}
                    · {formatDateTime(order.createdAt)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {onUpdateOrderStatus && (
                    <button
                      type="button"
                      onClick={() => onUpdateOrderStatus(order.id, 'Diproses')}
                      aria-label={`Konfirmasi pesanan ${order.orderNumber}`}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 transition-colors whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Konfirmasi</span>
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3 rounded-xl border border-emerald-100 bg-emerald-50/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-emerald-800">
            <span className="inline-flex items-center gap-1.5 font-medium">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
              Semua pesanan masuk saat ini sudah dikonfirmasi.
            </span>
            {alerts.todayIncomingCount > 0 && (
              <span className="font-mono font-semibold tabular-nums">
                Pesanan masuk hari ini: {alerts.todayIncomingCount}
              </span>
            )}
          </div>
        )}
      </section>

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
            {alerts.todayIncomingCount} pesanan masuk hari ini
          </p>
        </div>

        <div className="rounded-2xl border border-pink-100 bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500">
            <span>Pesanan Baru (Pending)</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <p className="font-mono text-2xl font-bold text-amber-700 tabular-nums">
            {alerts.unconfirmedCount}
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
