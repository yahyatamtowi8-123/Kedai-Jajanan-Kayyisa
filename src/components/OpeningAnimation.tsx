import { useEffect, useRef } from 'react';
import { motion } from 'motion/react';
import type { StoreSettings } from '../types';
import { BrandLogo } from './BrandLogo';

interface OpeningAnimationProps {
  settings: StoreSettings;
  isFullscreen?: boolean;
  onInteract?: () => void;
  onComplete: () => void;
}

export function OpeningAnimation({
  settings,
  isFullscreen = false,
  onInteract,
  onComplete,
}: OpeningAnimationProps) {
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    const timer = window.setTimeout(() => {
      onCompleteRef.current();
    }, 2200);
    return () => window.clearTimeout(timer);
  }, []);

  return (
    <div
      onClick={() => onInteract?.()}
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-gradient-to-br from-[#FDF2F8]/95 via-white/95 to-[#FCE7F3]/95 backdrop-blur-xs px-6 text-center cursor-pointer"
      role="status"
      aria-label={`Membuka ${settings.storeName}`}
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.85, y: 14 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.55, ease: [0.16, 1, 0.3, 1] }}
        className="flex flex-col items-center max-w-md"
      >
        <motion.div
          animate={{ y: [0, -6, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
          className="mb-5"
        >
          <BrandLogo
            logoUrl={settings.customLogoUrl}
            storeName={settings.storeName}
            size="lg"
            className="w-24 h-24 rounded-3xl shadow-lg shadow-pink-500/25"
          />
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2, duration: 0.45 }}
          className="font-display text-3xl sm:text-4xl font-extrabold tracking-tight text-[#231521]"
        >
          {settings.storeName}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.35, duration: 0.45 }}
          className="text-sm sm:text-base text-pink-700 font-medium mt-2"
        >
          {settings.tagline}
        </motion.p>

        {/* Progress Bar Halus */}
        <div className="w-52 h-1.5 rounded-full bg-pink-100 overflow-hidden mt-7">
          <motion.div
            initial={{ scaleX: 0 }}
            animate={{ scaleX: 1 }}
            transition={{ duration: 2.0, ease: 'easeInOut' }}
            style={{ transformOrigin: 'left center' }}
            className="h-full w-full bg-gradient-to-r from-[#FF1493] to-[#EC4899]"
          />
        </div>

        {!isFullscreen && (
          <p className="mt-4 text-xs font-medium text-pink-700/80">
            Ketuk layar untuk langsung masuk mode layar penuh
          </p>
        )}
      </motion.div>
    </div>
  );
}
