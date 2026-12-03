import { CheckCircle2, ClipboardCheck, FileDown, ShoppingBag, UtensilsCrossed } from 'lucide-react';

interface OrderTutorialContentProps {
  compact?: boolean;
  onStartOrder?: () => void;
  startOrderLabel?: string;
}

const TUTORIAL_STEPS = [
  {
    step: 1,
    title: 'Pilih Menu, Variasi & Harga',
    description:
      'Jelajahi daftar jajanan di Etalase, pilih variasi rasa/topping dan pilihan harga/porsi jika tersedia, lalu tekan tombol Tambah.',
    icon: UtensilsCrossed,
  },
  {
    step: 2,
    title: 'Buka Keranjang & Isi Data',
    description:
      'Klik tombol Keranjang untuk mengecek pesanan, lalu isi Nama, Nomor WhatsApp, pilih Ambil di Tempat atau Antar ke Alamat, dan Metode Pembayaran.',
    icon: ShoppingBag,
  },
  {
    step: 3,
    title: 'Konfirmasi Pesanan',
    description:
      'Pastikan rincian pesanan dan data Anda sudah benar, lalu tekan Konfirmasi Pesanan agar order langsung diproses oleh kasir kedai.',
    icon: ClipboardCheck,
  },
  {
    step: 4,
    title: 'Simpan Struk PDF atau Kirim WA',
    description:
      'Struk digital akan tampil otomatis. Anda dapat mengunduh Struk (PDF) atau menekan Kirim via WhatsApp Toko langsung dari tampilan struk.',
    icon: FileDown,
  },
];

export function OrderTutorialContent({
  compact = false,
  onStartOrder,
  startOrderLabel = 'Lihat Menu Etalase',
}: OrderTutorialContentProps) {
  return (
    <div className="space-y-3">
      <ol
        className={`grid gap-2.5 ${
          compact ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1 md:grid-cols-2 lg:grid-cols-4'
        }`}
      >
        {TUTORIAL_STEPS.map((item) => {
          const Icon = item.icon;
          return (
            <li
              key={item.step}
              className="rounded-xl border border-pink-100 bg-white/95 p-3.5 flex items-start gap-3 shadow-2xs"
            >
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[#FF1493] to-[#EC4899] text-white flex items-center justify-center font-mono text-xs font-bold shrink-0">
                {item.step}
              </div>
              <div className="min-w-0 space-y-1">
                <p className="text-xs font-bold text-[#231521] flex items-center gap-1.5">
                  <Icon className="w-3.5 h-3.5 text-pink-600 shrink-0" />
                  <span>{item.title}</span>
                </p>
                <p className="text-[11px] sm:text-xs text-slate-600 leading-relaxed">
                  {item.description}
                </p>
              </div>
            </li>
          );
        })}
      </ol>

      {onStartOrder && (
        <div className="flex justify-end">
          <button
            type="button"
            onClick={onStartOrder}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white text-xs font-semibold hover:brightness-105 transition-all"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{startOrderLabel}</span>
          </button>
        </div>
      )}
    </div>
  );
}
