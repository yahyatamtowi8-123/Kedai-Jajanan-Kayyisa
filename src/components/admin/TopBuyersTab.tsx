import { useMemo } from 'react';
import { Award, Crown, Gift, Heart, MessageCircle, Star } from 'lucide-react';
import type { Order, StoreSettings } from '../../types';
import {
  buildWhatsAppUrl,
  calculateTopBuyers,
  formatMonthLabel,
  getStorefrontRewardStatus,
} from '../../utils/business';
import { formatRupiah, formatShortDate } from '../../utils/format';

interface TopBuyersTabProps {
  orders: Order[];
  settings: StoreSettings;
}

const MEDALS = [
  {
    rankLabel: 'Juara 1',
    icon: Crown,
    bg: 'bg-gradient-to-br from-[#FFFBEB] via-white to-[#FEF3C7]',
    border: 'border-amber-300',
    accent: 'text-amber-600',
    badgeBg: 'bg-amber-100 text-amber-800',
  },
  {
    rankLabel: 'Juara 2',
    icon: Star,
    bg: 'bg-gradient-to-br from-[#FDF2F8] via-white to-[#FCE7F3]',
    border: 'border-pink-200',
    accent: 'text-pink-600',
    badgeBg: 'bg-pink-100 text-pink-800',
  },
  {
    rankLabel: 'Juara 3',
    icon: Heart,
    bg: 'bg-gradient-to-br from-[#FFF1F2] via-white to-[#FFE4E6]',
    border: 'border-rose-200',
    accent: 'text-rose-500',
    badgeBg: 'bg-rose-100 text-rose-800',
  },
];

export function TopBuyersTab({ orders, settings }: TopBuyersTabProps) {
  const topBuyers = useMemo(() => calculateTopBuyers(orders), [orders]);
  const winnerLimit = settings.rewardSettings?.winnerCount || 3;
  const rewardStatus = useMemo(
    () => getStorefrontRewardStatus(orders, settings.rewardSettings),
    [orders, settings.rewardSettings]
  );
  const podium = topBuyers.slice(0, 3);

  const buildPromoUrl = (name: string, whatsapp: string, totalSpent: number) => {
    const msg = `Halo Kak *${name}*! Terima kasih sudah jadi pelanggan setia *${settings.storeName}* (total belanja ${formatRupiah(
      totalSpent
    )}). Spesial buat Kakak, ada bonus jajanan/promo menarik untuk order berikutnya ya!`;
    return buildWhatsAppUrl(whatsapp, msg);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-bold text-[#231521]">
            Leaderboard Pelanggan Paling Loyal
          </h2>
          <p className="text-xs text-slate-500">
            Dihitung otomatis dari seluruh pesanan berstatus Selesai · Kuota Reward: Top{' '}
            {winnerLimit} Pemenang
          </p>
        </div>
        <span className="text-xs font-medium text-pink-700 tabular-nums">
          {topBuyers.length} pelanggan tercatat
        </span>
      </div>

      {settings.rewardSettings?.enabled && rewardStatus.winners.length > 0 && (
        <div className="rounded-2xl border border-pink-200 bg-[#FDF2F8]/80 p-4 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-bold text-pink-700 flex items-center gap-1.5">
              <Gift className="w-4 h-4 text-[#FF1493]" />
              <span>
                {rewardStatus.isOfficial
                  ? `Pemenang Resmi Reward ${formatMonthLabel(rewardStatus.monthKey)} (Top ${winnerLimit})`
                  : `Hasil Sementara Pemenang Reward ${formatMonthLabel(rewardStatus.monthKey)} (Top ${winnerLimit})`}
              </span>
            </p>
            <span className="text-[11px] font-medium text-slate-600">
              {rewardStatus.isOfficial
                ? 'Sudah diumumkan (khusus pemenang dapat mengklaim)'
                : 'Menunggu pengumuman akhir bulan'}
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {rewardStatus.winners.map((w) => (
              <div
                key={`reward-preview-${w.rank}`}
                className="rounded-xl bg-white border border-pink-100 px-3.5 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-pink-700">Juara {w.rank}</p>
                  <p className="text-xs font-bold text-[#231521] truncate">{w.name}</p>
                  <p className="text-[11px] text-slate-500 truncate">{w.prizeTitle}</p>
                </div>
                <span className="text-xs font-mono font-bold text-slate-800 tabular-nums shrink-0">
                  {formatRupiah(w.totalSpent)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {topBuyers.length === 0 ? (
        <div className="rounded-2xl border border-pink-100 bg-white py-14 px-6 text-center space-y-2">
          <Award className="w-10 h-10 text-pink-400 mx-auto" />
          <p className="font-display font-bold text-base text-[#231521]">
            Belum ada data pelanggan selesai
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Begitu ada pesanan yang diubah statusnya menjadi Selesai, peringkat pelanggan loyal
            akan muncul di sini.
          </p>
        </div>
      ) : (
        <>
          {/* Podium Juara 1, 2, 3 */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {podium.map((buyer, index) => {
              const medal = MEDALS[index];
              const Icon = medal.icon;
              return (
                <article
                  key={buyer.customerKey}
                  className={`rounded-2xl border ${medal.border} ${medal.bg} p-5 flex flex-col justify-between gap-4`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <span
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold ${medal.badgeBg}`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{medal.rankLabel}</span>
                      </span>
                      <h3 className="font-display text-lg font-bold text-[#231521] mt-2.5">
                        {buyer.name}
                      </h3>
                      <p className="text-xs font-mono text-slate-500">
                        {buyer.whatsapp || 'Tanpa nomor WA'}
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-3 border-t border-black/5">
                    <div>
                      <p className="text-[11px] text-slate-500">Total Belanja</p>
                      <p className="font-mono text-sm font-bold text-[#231521] tabular-nums">
                        {formatRupiah(buyer.totalSpent)}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] text-slate-500">Frekuensi</p>
                      <p className="font-mono text-sm font-bold text-pink-700 tabular-nums">
                        {buyer.orderCount}x Order
                      </p>
                    </div>
                  </div>

                  {buyer.whatsapp && (
                    <a
                      href={buildPromoUrl(buyer.name, buyer.whatsapp, buyer.totalSpent)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-3 rounded-xl bg-white border border-pink-200 text-xs font-semibold text-pink-700 hover:bg-[#FDF2F8] transition-colors"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Kirim Apresiasi / Promo WA</span>
                    </a>
                  )}
                </article>
              );
            })}
          </div>

          {/* Tabel Peringkat Lengkap */}
          <div className="rounded-2xl border border-pink-100 bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-pink-100 bg-[#FDF2F8]/80 text-xs font-semibold text-slate-600">
                    <th className="py-3 px-4 w-16">Peringkat</th>
                    <th className="py-3 px-4">Nama Pelanggan</th>
                    <th className="py-3 px-4">No. WhatsApp</th>
                    <th className="py-3 px-4 text-right">Jumlah Order</th>
                    <th className="py-3 px-4 text-right">Total Belanja</th>
                    <th className="py-3 px-4">Order Terakhir</th>
                    <th className="py-3 px-4 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-pink-100 text-sm">
                  {topBuyers.map((buyer, index) => (
                    <tr key={buyer.customerKey} className="hover:bg-[#FDF2F8]/40 transition-colors">
                      <td className="py-3 px-4 font-mono font-bold text-pink-700 tabular-nums">
                        #{index + 1}
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#231521]">{buyer.name}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600">
                        {buyer.whatsapp || '-'}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-800">
                        {buyer.orderCount}x
                      </td>
                      <td className="py-3 px-4 text-right font-mono font-bold tabular-nums text-[#231521]">
                        {formatRupiah(buyer.totalSpent)}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500">
                        {formatShortDate(buyer.lastOrderAt)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        {buyer.whatsapp ? (
                          <a
                            href={buildPromoUrl(buyer.name, buyer.whatsapp, buyer.totalSpent)}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Kirim promo WhatsApp ke ${buyer.name}`}
                            className="inline-flex items-center justify-center gap-1.5 w-8 h-8 sm:w-auto sm:h-auto sm:px-3 sm:py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition-colors whitespace-nowrap"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Kirim Promo</span>
                          </a>
                        ) : (
                          <span className="text-xs text-slate-400">-</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
