import { useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  AtSign,
  Award,
  BellRing,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  FileText,
  Gift,
  LogOut,
  Maximize2,
  MessageCircle,
  RotateCcw,
  Save,
  User,
} from 'lucide-react';
import type {
  CustomerAccount,
  MonthlyWinner,
  Order,
  Product,
  RewardClaim,
  StoreSettings,
} from '../types';
import {
  buildWhatsAppUrl,
  canCustomerClaimWinnerReward,
  doesCustomerMatchWinner,
  findRewardClaimForWinner,
  formatMonthLabel,
  getRewardOptionsForWinner,
  validateCustomerRegistration,
  type StorefrontRewardStatus,
} from '../utils/business';
import { formatDateTime, formatRupiah, normalizeWhatsAppNumber } from '../utils/format';
import { compressImageFileToDataUrl } from '../utils/image';
import { BrandLogo } from './BrandLogo';
import { OrderEditBar } from './OrderEditBar';
import { OrderTutorialContent } from './OrderTutorialContent';
import { QrisPaymentSection } from './QrisPaymentSection';

interface CustomerAccountViewProps {
  customer: CustomerAccount;
  allCustomers: CustomerAccount[];
  orders: Order[];
  products: Product[];
  settings: StoreSettings;
  rewardStatus: StorefrontRewardStatus;
  rewardClaims: RewardClaim[];
  onUpdateProfile: (updated: CustomerAccount) => void;
  onUpdateCustomerOrder: (orderId: string, updatedOrder: Order) => void;
  onUpdatePaymentProof?: (orderId: string, proofUrl: string, uploadedAt?: string) => void;
  onSelectOrderReceipt?: (order: Order) => void;
  onClaimReward: (winner: MonthlyWinner) => void;
  onOpenRewardSelection: () => void;
  onBackToStorefront: () => void;
  onLogout: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export function CustomerAccountView({
  customer,
  allCustomers,
  orders,
  products,
  settings,
  rewardStatus,
  rewardClaims,
  onUpdateProfile,
  onUpdateCustomerOrder,
  onUpdatePaymentProof,
  onSelectOrderReceipt,
  onClaimReward,
  onOpenRewardSelection,
  onBackToStorefront,
  onLogout,
  isFullscreen = false,
  onToggleFullscreen,
}: CustomerAccountViewProps) {
  const [name, setName] = useState(customer.name);
  const [address, setAddress] = useState(customer.address);
  const [phone, setPhone] = useState(customer.phone);
  const [newPassword, setNewPassword] = useState('');
  const [avatarUrl, setAvatarUrl] = useState(customer.avatarUrl || '');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [savedMsg, setSavedMsg] = useState('');
  const [showTutorial, setShowTutorial] = useState(false);

  const myOrders = useMemo(() => {
    const cleanCustPhone = normalizeWhatsAppNumber(customer.phone);
    return [...orders]
      .filter((o) => {
        if (o.customerId && o.customerId === customer.id) return true;
        const ordPhone = normalizeWhatsAppNumber(o.customerWhatsapp);
        if (cleanCustPhone && ordPhone && cleanCustPhone === ordPhone) return true;
        return !ordPhone && o.customerName.trim().toLowerCase() === customer.name.trim().toLowerCase();
      })
      .sort((a, b) => (b.createdAt > a.createdAt ? 1 : -1));
  }, [orders, customer]);

  const myWinEntry = useMemo(
    () => rewardStatus.winners.find((w) => doesCustomerMatchWinner(customer, w)) || null,
    [rewardStatus.winners, customer]
  );

  const myExistingClaim = useMemo(() => {
    if (!myWinEntry) return undefined;
    return findRewardClaimForWinner(rewardClaims, myWinEntry.monthKey, myWinEntry.rank);
  }, [myWinEntry, rewardClaims]);

  const myRewardOptions = useMemo(
    () =>
      myWinEntry
        ? getRewardOptionsForWinner(myWinEntry, settings.rewardSettings)
        : [],
    [myWinEntry, settings.rewardSettings]
  );
  const hasRewardChoices = myRewardOptions.length >= 2;

  const claimCheck = useMemo(() => {
    if (!myWinEntry) {
      return {
        allowed: false,
        reason: `Klaim reward hanya tersedia khusus untuk pemenang Juara 1 s.d. ${settings.rewardSettings?.winnerCount || 3}.`,
      };
    }
    return canCustomerClaimWinnerReward({
      customer,
      winner: myWinEntry,
      rewardSettings: settings.rewardSettings,
      announcedMonthKey: rewardStatus.isOfficial ? rewardStatus.monthKey : '',
      claims: rewardClaims,
    });
  }, [customer, myWinEntry, settings.rewardSettings, rewardStatus, rewardClaims]);

  const myAllClaims = useMemo(
    () =>
      rewardClaims.filter(
        (c) =>
          c.customerId === customer.id ||
          normalizeWhatsAppNumber(c.customerPhone) ===
            normalizeWhatsAppNumber(customer.phone)
      ),
    [rewardClaims, customer]
  );

  const handleAvatarUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const nextUrl = await compressImageFileToDataUrl(file, 256, 0.85);
      setAvatarUrl(nextUrl);
      onUpdateProfile({
        ...customer,
        avatarUrl: nextUrl,
        updatedAt: new Date().toISOString(),
      });
      setSavedMsg('Foto profil berhasil diperbarui secara permanen.');
    } catch {
      setSavedMsg('');
    }
  };

  const handleSaveProfile = (e: FormEvent) => {
    e.preventDefault();
    const validation = validateCustomerRegistration(
      {
        name,
        address,
        phone,
        password: newPassword,
      },
      allCustomers,
      customer.id
    );

    if (Object.keys(validation).length > 0) {
      setErrors(validation);
      setSavedMsg('');
      return;
    }

    setErrors({});
    onUpdateProfile({
      ...customer,
      name: name.trim(),
      address: address.trim(),
      phone: normalizeWhatsAppNumber(phone),
      password: newPassword ? newPassword : customer.password,
      avatarUrl: avatarUrl.trim(),
      updatedAt: new Date().toISOString(),
    });
    setNewPassword('');
    setSavedMsg('Data profil dan foto Anda berhasil disimpan secara permanen.');
  };

  return (
    <div className="relative z-10 min-h-screen text-[#231521]">
      {/* Header Akun */}
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-pink-100">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo
              logoUrl={settings.customLogoUrl}
              storeName={settings.storeName}
              size="sm"
            />
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-[#231521] truncate">
                Akun Pelanggan
              </h1>
              <p className="text-xs text-pink-700 truncate font-mono">
                @{customer.username} · {settings.storeName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleFullscreen && !isFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label="Masuk layar penuh"
                title="Layar Penuh"
                className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap"
              >
                <Maximize2 className="w-4 h-4" />
                <span className="hidden sm:inline">Layar Penuh</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToStorefront}
              aria-label="Kembali ke Etalase"
              className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Kembali ke Etalase</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              aria-label="Keluar dari akun pelanggan"
              className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-rose-50 hover:text-rose-700 transition-colors whitespace-nowrap"
            >
              <LogOut className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-24 space-y-6">
        {/* Banner Status Pemenang Reward Bulanan (Hanya Pemenang Resmi yang Bisa Klaim) */}
        {myWinEntry && rewardStatus.isOfficial ? (
          <section className="rounded-2xl border border-pink-300 bg-gradient-to-br from-[#FDF2F8]/95 via-white/95 to-[#FCE7F3]/95 p-5 sm:p-6 shadow-xs">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="space-y-1.5">
                <p className="text-xs font-bold text-pink-700 flex items-center gap-1.5">
                  <Award className="w-4 h-4 text-[#FF1493]" />
                  <span>
                    Selamat! Kamu Juara {myWinEntry.rank} Reward Bulan{' '}
                    {formatMonthLabel(rewardStatus.monthKey)}
                  </span>
                </p>
                <h2 className="font-display text-xl font-extrabold text-[#231521]">
                  {myWinEntry.prizeTitle}
                </h2>
                <p className="text-xs text-slate-600 tabular-nums">
                  Berdasarkan {myWinEntry.orderCount} pesanan selesai dengan total belanja{' '}
                  <strong>{formatRupiah(myWinEntry.totalSpent)}</strong>.
                </p>
                {hasRewardChoices && !myExistingClaim && (
                  <p className="text-xs font-medium text-pink-700">
                    Tersedia {myRewardOptions.length} pilihan hadiah: {myRewardOptions.join(' · ')}
                  </p>
                )}
              </div>

              {myExistingClaim ? (
                <div className="rounded-2xl bg-white border border-emerald-200 px-4 py-3 space-y-1.5 shrink-0">
                  <p className="text-xs font-semibold text-emerald-700 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>Reward Sudah Diklaim</span>
                  </p>
                  <p className="text-xs font-semibold text-slate-800">
                    Hadiah: {myExistingClaim.prizeTitle}
                  </p>
                  <p className="font-mono text-sm font-bold text-[#231521]">
                    Kode: {myExistingClaim.voucherCode}
                  </p>
                  {normalizeWhatsAppNumber(settings.whatsappNumber) && (
                    <a
                      href={buildWhatsAppUrl(
                        settings.whatsappNumber,
                        `Halo *${settings.storeName}*! Saya *${customer.name}* (${customer.phone}) ingin menukarkan klaim Reward *Juara ${myExistingClaim.rank}* bulan *${formatMonthLabel(myExistingClaim.monthKey)}*:\nHadiah: *${myExistingClaim.prizeTitle}*\nKode Voucher: *${myExistingClaim.voucherCode}*`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Tukar via WhatsApp Kedai</span>
                    </a>
                  )}
                </div>
              ) : claimCheck.allowed ? (
                <button
                  type="button"
                  onClick={() =>
                    hasRewardChoices ? onOpenRewardSelection() : onClaimReward(myWinEntry)
                  }
                  className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 text-white text-sm font-semibold shadow-md shadow-pink-500/25 transition-all shrink-0"
                >
                  <Gift className="w-4 h-4" />
                  <span>
                    {hasRewardChoices ? 'Pilih & Klaim Reward' : 'Klaim Reward Sekarang'}
                  </span>
                </button>
              ) : null}
            </div>
          </section>
        ) : myWinEntry && !rewardStatus.isOfficial ? (
          <section className="rounded-2xl border border-pink-200 bg-[#FDF2F8]/95 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <p className="text-xs font-bold text-pink-700 flex items-center gap-1.5">
                <Award className="w-4 h-4 text-[#FF1493]" />
                <span>
                  Peringkat Sementara #{myWinEntry.rank} · {formatMonthLabel(rewardStatus.monthKey)}
                </span>
              </p>
              <p className="text-xs text-slate-600">
                Kamu sedang berada di posisi kandidat pemenang (<strong>{myWinEntry.prizeTitle}</strong>).
                Tombol klaim reward akan aktif khusus untuk pemenang resmi setelah pengumuman akhir bulan.
              </p>
            </div>
            <span className="text-xs font-mono font-bold text-pink-700 tabular-nums shrink-0">
              {formatRupiah(myWinEntry.totalSpent)}
            </span>
          </section>
        ) : settings.rewardSettings?.enabled ? (
          <section className="rounded-2xl border border-pink-100 bg-white/95 px-4 py-3.5 flex items-center gap-3 text-xs text-slate-600">
            <Gift className="w-4 h-4 text-pink-500 shrink-0" />
            <span>
              Klaim reward bulanan hanya tersedia khusus bagi pemenang Juara 1 s.d.{' '}
              <strong>{settings.rewardSettings.winnerCount}</strong>. Terus bertransaksi untuk
              masuk daftar pemenang!
            </span>
          </section>
        ) : null}

        {/* Bilah Tutorial Melakukan Pemesanan (Hanya tombol; tampil isinya bila diklik) */}
        <section className="rounded-2xl border border-pink-200 bg-white/95 shadow-xs overflow-hidden">
          <button
            type="button"
            onClick={() => setShowTutorial((prev) => !prev)}
            aria-expanded={showTutorial}
            aria-controls="customer-order-tutorial-panel"
            className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FDF2F8]/70 transition-colors"
          >
            <span className="inline-flex items-center gap-2.5 text-sm font-display font-bold text-[#231521]">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white flex items-center justify-center shrink-0">
                <BookOpen className="w-4 h-4" />
              </span>
              <span>Tutorial Melakukan Pemesanan</span>
            </span>
            {showTutorial ? (
              <ChevronUp className="w-4 h-4 text-pink-700 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-pink-700 shrink-0" />
            )}
          </button>

          {showTutorial && (
            <div
              id="customer-order-tutorial-panel"
              className="px-4 sm:px-5 pb-4 pt-3 border-t border-pink-100 bg-[#FDF2F8]/40"
            >
              <OrderTutorialContent
                compact
                onStartOrder={onBackToStorefront}
                startOrderLabel="Pesan Sekarang di Etalase"
              />
            </div>
          )}
        </section>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Pengaturan Data & Foto Profil Pelanggan */}
          <section className="lg:col-span-6 rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#231521]">
                  Pengaturan Akun &amp; Foto Profil
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Perbarui foto profil, nama, alamat pengiriman, nomor HP, atau password Anda.
                </p>
              </div>
              <div className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[#FDF2F8] border border-pink-200 text-xs font-mono font-bold text-pink-700">
                <AtSign className="w-3.5 h-3.5" />
                <span>{customer.username}</span>
              </div>
            </div>

            {savedMsg && (
              <div
                role="status"
                className="rounded-xl bg-emerald-50 border border-emerald-200 px-3.5 py-2.5 text-xs font-medium text-emerald-800 flex items-center gap-2"
              >
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{savedMsg}</span>
              </div>
            )}

            {/* Foto Profil Preview & Upload */}
            <div className="rounded-2xl border border-pink-100 bg-[#FDF2F8]/60 p-4 flex flex-col sm:flex-row sm:items-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden bg-white border border-pink-200 flex items-center justify-center shrink-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={`Foto profil ${customer.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <User className="w-8 h-8 text-pink-400" />
                )}
              </div>

              <div className="flex-1 space-y-2">
                <p className="text-xs font-semibold text-slate-800">Edit Foto Profil</p>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-pink-700 cursor-pointer hover:bg-pink-50">
                    <Camera className="w-3.5 h-3.5" />
                    <span>Upload</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleAvatarUpload}
                      className="sr-only"
                    />
                  </label>
                  {avatarUrl && (
                    <button
                      type="button"
                      onClick={() => {
                        setAvatarUrl('');
                        onUpdateProfile({
                          ...customer,
                          avatarUrl: '',
                          updatedAt: new Date().toISOString(),
                        });
                        setSavedMsg('Foto profil dihapus.');
                      }}
                      aria-label="Hapus foto profil"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white text-xs text-slate-600 hover:bg-slate-50"
                    >
                      <RotateCcw className="w-3 h-3" />
                      <span className="hidden sm:inline">Hapus Foto</span>
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  aria-label="URL Foto Profil"
                  value={avatarUrl}
                  onChange={(e) => setAvatarUrl(e.target.value)}
                  placeholder="Atau tempel URL foto profil..."
                  className="w-full px-3 py-1.5 rounded-xl border border-pink-200 bg-white text-xs"
                />
              </div>
            </div>

            <form onSubmit={handleSaveProfile} className="space-y-3.5">
              <div>
                <label htmlFor="cust-username-ro" className="block text-xs font-medium text-slate-700 mb-1">
                  Username Akun (Otomatis)
                </label>
                <input
                  id="cust-username-ro"
                  type="text"
                  readOnly
                  value={customer.username}
                  className="w-full px-3.5 py-2 rounded-xl border border-pink-100 bg-[#FDF2F8]/60 text-sm font-mono text-pink-800"
                />
              </div>

              <div>
                <label htmlFor="cust-name" className="block text-xs font-medium text-slate-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  id="cust-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
                />
                {errors.name && (
                  <p className="text-xs text-rose-600 mt-1" role="alert">
                    {errors.name}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="cust-phone" className="block text-xs font-medium text-slate-700 mb-1">
                  Nomor HP / WhatsApp
                </label>
                <input
                  id="cust-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm font-mono"
                />
                {errors.phone && (
                  <p className="text-xs text-rose-600 mt-1" role="alert">
                    {errors.phone}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="cust-address" className="block text-xs font-medium text-slate-700 mb-1">
                  Alamat Lengkap
                </label>
                <textarea
                  id="cust-address"
                  rows={2}
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-pink-200 text-sm"
                />
                {errors.address && (
                  <p className="text-xs text-rose-600 mt-1" role="alert">
                    {errors.address}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="cust-pass" className="block text-xs font-medium text-slate-700 mb-1">
                  Password Baru (Kosongkan jika tidak diganti)
                </label>
                <input
                  id="cust-pass"
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 4 karakter"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-pink-200 text-sm"
                />
                {errors.password && (
                  <p className="text-xs text-rose-600 mt-1" role="alert">
                    {errors.password}
                  </p>
                )}
              </div>

              <button
                type="submit"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-sm font-semibold hover:brightness-105 transition-all"
              >
                <Save className="w-4 h-4" />
                <span>Simpan Perubahan</span>
              </button>
            </form>
          </section>

          {/* Riwayat Klaim Reward & Riwayat Pesanan */}
          <div className="lg:col-span-6 space-y-6">
            <section className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#231521]">
                  Riwayat Klaim Reward Saya
                </h2>
                <span className="text-xs font-mono text-pink-700 tabular-nums">
                  {myAllClaims.length} klaim
                </span>
              </div>

              {myAllClaims.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Belum ada reward yang diklaim. Terus belanja untuk masuk peringkat juara bulanan!
                </p>
              ) : (
                <ul className="divide-y divide-pink-100">
                  {myAllClaims.map((claim) => (
                    <li key={claim.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-pink-700">
                          Juara {claim.rank} · {formatMonthLabel(claim.monthKey)}
                        </p>
                        <p className="text-sm font-semibold text-slate-900 truncate">
                          {claim.prizeTitle}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500">
                          Voucher: {claim.voucherCode}
                        </p>
                      </div>
                      <span className="text-xs font-semibold text-emerald-700 shrink-0">
                        Diklaim
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-2xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-bold text-[#231521]">
                  Riwayat Pesanan Saya
                </h2>
                <span className="text-xs font-mono text-pink-700 tabular-nums">
                  {myOrders.length} pesanan
                </span>
              </div>

              {myOrders.length === 0 ? (
                <p className="text-xs text-slate-500 py-4">
                  Belum ada transaksi atas nomor HP Anda.
                </p>
              ) : (
                <ul className="divide-y divide-pink-100">
                  {myOrders.slice(0, 20).map((ord) => (
                    <li key={ord.id} className="py-3 space-y-2">
                      <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-mono text-xs font-bold text-pink-700">
                              {ord.orderNumber}
                            </p>
                            {ord.orderType === 'Ambil di Tempat' && ord.readyForPickupAt && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-800 text-[10px] font-bold">
                                <BellRing className="w-3 h-3" />
                                <span>Siap Dijemput</span>
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-600 truncate">
                            {ord.items.map((i) => `${i.quantity}x ${i.name}`).join(', ')}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {formatDateTime(ord.createdAt)} · {ord.orderType} · {ord.paymentMethod}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-sm font-bold text-[#231521] tabular-nums">
                            {formatRupiah(ord.totalAmount)}
                          </p>
                          <p className="text-xs font-semibold text-pink-700">{ord.status}</p>
                          {onSelectOrderReceipt && (
                            <button
                              type="button"
                              onClick={() => onSelectOrderReceipt(ord)}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-pink-700 hover:underline mt-0.5"
                            >
                              <FileText className="w-3 h-3" />
                              <span>Struk</span>
                            </button>
                          )}
                        </div>
                      </div>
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
                        onSaveEditedOrder={onUpdateCustomerOrder}
                      />
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      </main>
    </div>
  );
}
