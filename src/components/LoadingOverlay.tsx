import { motion } from 'motion/react';
import { Loader2 } from 'lucide-react';
import type { StoreSettings } from '../types';
import { BrandLogo } from './BrandLogo';

interface LoadingOverlayProps {
  isOpen: boolean;
  message: string;
  settings: StoreSettings;
}

export function LoadingOverlay({ isOpen, message, settings }: LoadingOverlayProps) {
  if (!isOpen) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={message}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#231521]/35 backdrop-blur-sm p-6"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.92, y: 8 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="w-full max-w-xs rounded-3xl bg-white/95 border border-pink-200 shadow-2xl p-6 flex flex-col items-center text-center gap-3.5"
      >
        <div className="relative flex items-center justify-center">
          <div className="absolute -inset-2 rounded-3xl bg-pink-200/40 animate-ping" />
          <BrandLogo
            logoUrl={settings.customLogoUrl}
            storeName={settings.storeName}
            size="lg"
            className="relative z-10 w-16 h-16 shadow-md shadow-pink-500/20"
          />
        </div>

        <div className="flex items-center gap-2 text-pink-700 font-semibold text-sm">
          <Loader2 className="w-4 h-4 animate-spin shrink-0" />
          <span>{message}</span>
        </div>

        <div className="w-36 h-1 rounded-full bg-pink-100 overflow-hidden">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '100%' }}
            transition={{ repeat: Infinity, duration: 0.9, ease: 'easeInOut' }}
            className="h-full w-1/2 rounded-full bg-gradient-to-r from-[#FF1493] to-[#EC4899]"
          />
        </div>
      </motion.div>
    </div>
  );
}
