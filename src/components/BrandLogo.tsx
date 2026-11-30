import { useEffect, useState } from 'react';

export const DEFAULT_KAYYISA_LOGO_URL =
  '/assets/aistudio/Gemini_Generated_Image_wrbcwlwrbcwlwrbc_ff5e5341.jpeg';

export function sanitizeLogoUrl(raw?: string): string {
  const trimmed = (raw || '').trim();
  if (!trimmed) return '';
  // Abaikan data URL yang terpotong batas panjang penyimpanan cloud (150.000 karakter)
  if (trimmed.startsWith('data:image/') && trimmed.length >= 149000) {
    return '';
  }
  return trimmed;
}

interface BrandLogoProps {
  logoUrl?: string;
  storeName: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export function BrandLogo({ logoUrl, storeName, size = 'md', className = '' }: BrandLogoProps) {
  const cleanCustom = sanitizeLogoUrl(logoUrl);
  const [customFailed, setCustomFailed] = useState(false);
  const [defaultFailed, setDefaultFailed] = useState(false);

  useEffect(() => {
    setCustomFailed(false);
  }, [cleanCustom]);

  const useCustom = Boolean(cleanCustom) && !customFailed;
  const activeSrc = useCustom ? cleanCustom : DEFAULT_KAYYISA_LOGO_URL;

  const dimClass =
    size === 'sm' ? 'w-9 h-9' : size === 'lg' ? 'w-14 h-14' : 'w-11 h-11';

  if (useCustom || !defaultFailed) {
    return (
      <div
        className={`${dimClass} rounded-2xl overflow-hidden bg-white border border-pink-200 shadow-xs shrink-0 flex items-center justify-center ${className}`}
      >
        <img
          src={activeSrc}
          alt={`Logo ${storeName}`}
          referrerPolicy="no-referrer"
          onError={() => {
            if (useCustom) {
              setCustomFailed(true);
            } else {
              setDefaultFailed(true);
            }
          }}
          className="w-full h-full object-cover"
        />
      </div>
    );
  }

  return (
    <div
      className={`${dimClass} rounded-2xl shrink-0 flex items-center justify-center bg-gradient-to-br from-[#FF1493] to-[#F43F5E] shadow-sm shadow-pink-500/25 ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 48 48" className="w-3/4 h-3/4" fill="none">
        <path
          d="M12 24C12 18.4772 16.4772 14 22 14H26C31.5228 14 36 18.4772 36 24V25.5C36 26.8807 34.8807 28 33.5 28H14.5C13.1193 28 12 26.8807 12 25.5V24Z"
          fill="#FFF1F7"
        />
        <circle cx="24" cy="9" r="3.2" fill="#FDE047" />
        <path
          d="M14.5 28H33.5L31.2 38.2C30.9038 39.5174 29.7336 40.5 28.3834 40.5H19.6166C18.2664 40.5 17.0962 39.5174 16.8 38.2L14.5 28Z"
          fill="#FCE7F3"
          stroke="#FFFFFF"
          strokeWidth="1.5"
        />
      </svg>
    </div>
  );
}
