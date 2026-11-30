import { useEffect, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  Award,
  CheckCircle2,
  Gift,
  Maximize2,
  MessageCircle,
  Minimize2,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import type {
  CustomerAccount,
  MonthlyWinner,
  RewardClaim,
  StoreSettings,
} from '../types';
import {
  buildWhatsAppUrl,
  formatMonthLabel,
} from '../utils/business';
import { formatRupiah, normalizeWhatsAppNumber } from '../utils/format';
import { BrandLogo } from './BrandLogo';

interface RewardSelectionViewProps {
  customer: CustomerAccount;
  winner: MonthlyWinner;
  options: string[];
  existingClaim?: RewardClaim;
  settings: StoreSettings;
  onConfirmClaim: (winner: MonthlyWinner, selectedPrizeTitle: string) => void;
  onBackToAccount: () => void;
  onBackToStorefront: () => void;
  isFullscreen?: boolean;
  onToggleFullscreen?: () => void;
}

export function RewardSelectionView({
  customer,
  winner,
  options,
  existingClaim,
  settings,
  onConfirmClaim,
  onBackToAccount,
  onBackToStorefront,
  isFullscreen = false,
  onToggleFullscreen,
}: RewardSelectionViewProps) {
  const [selectedOption, setSelectedOption] = useState<string>(
    () => existingClaim?.prizeTitle || options[0] || winner.prizeTitle
  );

  useEffect(() => {
    if (existingClaim?.prizeTitle) {
      setSelectedOption(existingClaim.prizeTitle);
    } else if (options.length > 0 && !options.includes(selectedOption)) {
      setSelectedOption(options[0]);
    }
  }, [existingClaim, options, selectedOption]);

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (existingClaim) return;
    const chosen = selectedOption.trim() || options[0] || winner.prizeTitle;
    onConfirmClaim(winner, chosen);
  };

  const monthLabel = formatMonthLabel(winner.monthKey);

  return (
    <div className="relative z-10 min-h-screen text-[#231521]">
      <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-pink-100">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <BrandLogo
              logoUrl={settings.customLogoUrl}
              storeName={settings.storeName}
              size="sm"
            />
            <div className="min-w-0">
              <h1 className="font-display text-base sm:text-lg font-bold text-[#231521] truncate">
                Pilih Hadiah Reward
              </h1>
              <p className="text-xs text-pink-700 truncate">
                Juara {winner.rank} · {monthLabel}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                aria-label={isFullscreen ? 'Keluar layar penuh' : 'Masuk layar penuh'}
                title={isFullscreen ? 'Keluar Layar Penuh' : 'Layar Penuh'}
                className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3 sm:py-2 rounded-xl border border-pink-200 bg-white text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors whitespace-nowrap"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-4 h-4" />
                ) : (
                  <Maximize2 className="w-4 h-4" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={onBackToAccount}
              aria-label="Kembali ke Akun Saya"
              className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 rounded-xl border border-pink-200 bg-[#FDF2F8] text-xs font-semibold text-pink-700 hover:bg-pink-100 transition-colors whitespace-nowrap"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden sm:inline">Akun Saya</span>
            </button>

            <button
              type="button"
              onClick={onBackToStorefront}
              aria-label="Ke Etalase"
              className="inline-flex items-center justify-center gap-1.5 w-10 h-10 sm:w-auto sm:h-auto sm:px-3.5 sm:py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-pink-50 hover:text-pink-700 transition-colors whitespace-nowrap"
            >
              <ShoppingBag className="w-4 h-4" />
              <span className="hidden sm:inline">Etalase</span>
            </button>
          </div>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-6 sm:py-8 pb-20 space-y-6">
        {/* Ringkasan Kemenangan */}
        <section className="rounded-3xl border border-pink-200 bg-gradient-to-br from-[#FDF2F8] via-white to-[#FCE7F3] p-5 sm:p-6 shadow-xs space-y-2">
          <p className="text-xs font-bold text-pink-700 flex items-center gap-1.5">
            <Award className="w-4 h-4 text-[#FF1493]" />
            <span>
              Selamat {customer.name}! Kamu Pemenang Juara {winner.rank} ({monthLabel})
            </span>
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-extrabold text-[#231521]">
            {existingClaim
              ? 'Hadiah Reward Kamu Telah Diklaim'
              : 'Silakan Pilih Salah Satu Hadiah Reward Favoritmu'}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 tabular-nums">
            Total {winner.orderCount} pesanan selesai dengan total belanja{' '}
            <strong className="text-[#231521]">{formatRupiah(winner.totalSpent)}</strong>.
          </p>
        </section>

        {existingClaim ? (
          <section className="rounded-3xl border border-emerald-200 bg-white/95 p-6 space-y-4 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div className="space-y-1">
                <p className="text-xs font-bold text-emerald-700">Reward Sudah Diklaim</p>
                <h3 className="font-display text-lg font-extrabold text-[#231521]">
                  {existingClaim.prizeTitle}
                </h3>
                <p className="font-mono text-sm font-bold text-pink-700">
                  Kode Voucher: {existingClaim.voucherCode}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-pink-100">
              {normalizeWhatsAppNumber(settings.whatsappNumber) && (
                <a
                  href={buildWhatsAppUrl(
                    settings.whatsappNumber,
                    `Halo *${settings.storeName}*! Saya *${customer.name}* (${customer.phone}) ingin menukarkan klaim Reward *Juara ${existingClaim.rank}* bulan *${formatMonthLabel(existingClaim.monthKey)}*:\nHadiah Dipilih: *${existingClaim.prizeTitle}*\nKode Voucher: *${existingClaim.voucherCode}*`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Tukar Hadiah via WhatsApp Kedai</span>
                </a>
              )}

              <button
                type="button"
                onClick={onBackToAccount}
                className="inline-flex items-center gap-2 px-4 py-3 rounded-2xl border border-pink-200 bg-[#FDF2F8] text-pink-700 text-sm font-semibold hover:bg-pink-100 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Kembali ke Akun Saya</span>
              </button>
            </div>
          </section>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="rounded-3xl border border-pink-100 bg-white/95 p-5 sm:p-6 space-y-5 shadow-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#FF1493]" />
                <h3 className="font-display text-base font-bold text-[#231521]">
                  Pilihan Hadiah Tersedia ({options.length})
                </h3>
              </div>
              <span className="text-xs text-slate-500">Pilih 1 hadiah</span>
            </div>

            <div className="grid grid-cols-1 gap-3" role="radiogroup" aria-label="Pilihan hadiah reward">
              {options.map((option, idx) => {
                const isSelected = selectedOption === option;
                const radioId = `reward-option-${idx}`;
                return (
                  <label
                    key={`${option}-${idx}`}
                    htmlFor={radioId}
                    className={`flex items-center justify-between gap-3 p-4 rounded-2xl border cursor-pointer transition-all ${
                      isSelected
                        ? 'border-[#FF1493] bg-[#FDF2F8] ring-2 ring-pink-500/20 shadow-xs'
                        : 'border-pink-100 bg-white hover:border-pink-300 hover:bg-[#FDF2F8]/40'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <input
                        id={radioId}
                        type="radio"
                        name="reward-choice"
                        value={option}
                        checked={isSelected}
                        onChange={() => setSelectedOption(option)}
                        className="w-4 h-4 accent-[#FF1493] shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-pink-700">
                          Pilihan #{idx + 1}
                        </p>
                        <p className="font-display text-sm sm:text-base font-bold text-[#231521]">
                          {option}
                        </p>
                      </div>
                    </div>

                    <Gift
                      className={`w-5 h-5 shrink-0 ${
                        isSelected ? 'text-[#FF1493]' : 'text-pink-300'
                      }`}
                    />
                  </label>
                );
              })}
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-pink-100">
              <p className="text-xs text-slate-500">
                Pilihan terpilih: <strong className="text-[#231521]">{selectedOption}</strong>
              </p>

              <button
                type="submit"
                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] hover:brightness-105 text-white text-sm font-semibold shadow-md shadow-pink-500/25 transition-all"
              >
                <Gift className="w-4 h-4" />
                <span>Konfirmasi &amp; Klaim Pilihan Reward</span>
              </button>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
