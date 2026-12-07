import { Maximize2, ShieldCheck } from 'lucide-react';
import type { StoreSettings } from '../types';
import { BrandLogo } from './BrandLogo';

interface MandatoryFullscreenGateProps {
  isOpen: boolean;
  hasPreviouslyEntered: boolean;
  settings: StoreSettings;
  onEnterFullscreen: () => void;
}

export function MandatoryFullscreenGate({
  isOpen,
  hasPreviouslyEntered,
  settings,
  onEnterFullscreen,
}: MandatoryFullscreenGateProps) {
  if (!isOpen) return null;

  return (
    <div
      data-testid="mandatory-fullscreen-gate"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mandatory-fullscreen-title"
      onClick={onEnterFullscreen}
      className="fixed inset-0 z-[90] flex items-center justify-center bg-gradient-to-br from-[#FDF2F8]/95 via-white/95 to-[#FCE7F3]/95 backdrop-blur-md p-5 cursor-pointer select-none"
    >
      <div
        onClick={(e) => {
          e.stopPropagation();
          onEnterFullscreen();
        }}
        className="w-full max-w-md rounded-3xl bg-white border border-pink-200 shadow-2xl shadow-pink-500/15 p-6 sm:p-8 text-center space-y-5"
      >
        <div className="flex flex-col items-center gap-3">
          <BrandLogo
            logoUrl={settings.customLogoUrl}
            storeName={settings.storeName}
            size="lg"
            className="w-20 h-20 rounded-2xl shadow-md shadow-pink-500/20"
          />
          <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-pink-700">
            <ShieldCheck className="w-4 h-4 text-[#FF1493]" />
            <span>Mode Layar Penuh Wajib</span>
          </div>
        </div>

        <div className="space-y-2">
          <h2
            id="mandatory-fullscreen-title"
            className="font-display text-xl sm:text-2xl font-extrabold text-[#231521]"
          >
            {hasPreviouslyEntered
              ? 'Tetap Gunakan Mode Layar Penuh'
              : `Buka ${settings.storeName} Layar Penuh`}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            {hasPreviouslyEntered
              ? 'Aplikasi ini wajib berjalan dalam mode layar penuh agar transaksi dan tampilan tetap fokus tanpa gangguan. Ketuk di mana saja untuk kembali ke layar penuh.'
              : 'Saat pertama kali mengakses aplikasi, tampilan wajib masuk ke mode layar penuh agar etalase, kasir, dan menu mudah digunakan. Ketuk tombol di bawah atau bagian mana saja di layar.'}
          </p>
        </div>

        <button
          type="button"
          data-testid="enter-mandatory-fullscreen-btn"
          onClick={(e) => {
            e.stopPropagation();
            onEnterFullscreen();
          }}
          className="w-full inline-flex items-center justify-center gap-2.5 py-3.5 px-5 rounded-2xl bg-gradient-to-r from-[#FF1493] to-[#EC4899] text-white font-semibold text-sm shadow-lg shadow-pink-500/25 hover:brightness-105 active:scale-[0.99] transition-all cursor-pointer"
        >
          <Maximize2 className="w-4 h-4 shrink-0" />
          <span>
            {hasPreviouslyEntered
              ? 'Kembali ke Layar Penuh'
              : 'Masuk Mode Layar Penuh'}
          </span>
        </button>

        <p className="text-[11px] text-slate-400">
          Ketuk di area mana saja untuk mengaktifkan layar penuh secara otomatis.
        </p>
      </div>
    </div>
  );
}
