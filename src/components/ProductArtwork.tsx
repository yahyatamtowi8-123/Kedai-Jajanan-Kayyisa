import { useEffect, useState } from 'react';
import { Coffee, UtensilsCrossed } from 'lucide-react';
import type { ArtworkId, ProductCategory } from '../types';

interface ProductArtworkProps {
  imageUrl?: string;
  artworkId?: ArtworkId;
  name: string;
  category: ProductCategory;
  className?: string;
}

function IllustratedFood({
  artworkId,
  category,
}: {
  artworkId?: ArtworkId;
  category: ProductCategory;
}) {
  if (artworkId === 'cireng') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#FFF5F8] via-[#FCE7F3] to-[#FFE4E6] flex items-center justify-center p-2.5">
        <svg viewBox="0 0 240 180" className="w-full h-full max-w-[140px]" fill="none">
          <ellipse cx="120" cy="144" rx="84" ry="16" fill="#FBCFE8" />
          <ellipse cx="120" cy="126" rx="76" ry="26" fill="#FFFFFF" stroke="#F472B6" strokeWidth="3" />
          <path d="M68 118C74 96 100 92 114 106C124 116 105 130 82 128C68 127 64 123 68 118Z" fill="#FEF3C7" stroke="#D97706" strokeWidth="2.5" />
          <path d="M112 114C120 92 146 92 158 108C166 120 146 130 124 126C110 124 108 120 112 114Z" fill="#FDE68A" stroke="#D97706" strokeWidth="2.5" />
          <path d="M90 100C98 80 126 80 134 98C139 109 120 115 102 112C88 110 86 105 90 100Z" fill="#FFFBEB" stroke="#D97706" strokeWidth="2.5" />
          {/* Mangkok saus rujak */}
          <ellipse cx="164" cy="116" rx="22" ry="12" fill="#991B1B" stroke="#7F1D1D" strokeWidth="2.5" />
          <ellipse cx="164" cy="114" rx="17" ry="7" fill="#DC2626" />
          <circle cx="158" cy="113" r="1.8" fill="#FEF08A" />
          <circle cx="168" cy="115" r="1.5" fill="#FEF08A" />
          <circle cx="96" cy="96" r="2" fill="#16A34A" />
          <circle cx="136" cy="108" r="2" fill="#16A34A" />
        </svg>
      </div>
    );
  }

  if (artworkId === 'pisang_nugget') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#FFFBEB] via-[#FEF3C7] to-[#FCE7F3] flex items-center justify-center p-2.5">
        <svg viewBox="0 0 240 180" className="w-full h-full max-w-[140px]" fill="none">
          <ellipse cx="120" cy="144" rx="82" ry="14" fill="#FDE68A" />
          <rect x="46" y="74" width="148" height="64" rx="18" fill="#FFFFFF" stroke="#F472B6" strokeWidth="3" />
          <rect x="64" y="88" width="48" height="24" rx="8" fill="#F59E0B" stroke="#B45309" strokeWidth="2" />
          <rect x="122" y="86" width="50" height="24" rx="8" fill="#FBBF24" stroke="#B45309" strokeWidth="2" />
          <rect x="88" y="102" width="56" height="24" rx="8" fill="#F59E0B" stroke="#B45309" strokeWidth="2" />
          {/* Coklat lumer */}
          <path d="M68 92C78 86 92 98 106 90" stroke="#451A03" strokeWidth="5" strokeLinecap="round" />
          <path d="M126 90C138 84 152 96 168 90" stroke="#451A03" strokeWidth="5" strokeLinecap="round" />
          <path d="M94 106C106 100 124 112 140 105" stroke="#451A03" strokeWidth="5" strokeLinecap="round" />
          {/* Parutan keju */}
          <path d="M74 86L82 82M134 83L144 80M108 100L118 97M124 102L134 99" stroke="#FEF08A" strokeWidth="3" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (artworkId === 'kopi_susu') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#FDF2F8] via-[#FCE7F3] to-[#FFF7ED] flex items-center justify-center p-2.5">
        <svg viewBox="0 0 240 180" className="w-full h-full max-w-[140px]" fill="none">
          <ellipse cx="120" cy="150" rx="54" ry="10" fill="#FBCFE8" />
          <path d="M84 54H156L146 144C145 148 141 151 136 151H104C99 151 95 148 94 144L84 54Z" fill="#FFFBEB" stroke="#DB2777" strokeWidth="3" />
          <path d="M88 86H152L146 140C145 144 142 146 138 146H102C98 146 95 144 94 140L88 86Z" fill="#D97706" fillOpacity="0.25" />
          <path d="M85 60H155L152 88H88L85 60Z" fill="#78350F" />
          <path d="M96 130C110 124 130 138 145 128L144 145H96L96 130Z" fill="#92400E" />
          {/* Es batu & sedotan pink */}
          <rect x="98" y="68" width="16" height="16" rx="4" fill="#FFFFFF" fillOpacity="0.55" />
          <rect x="122" y="74" width="15" height="15" rx="4" fill="#FFFFFF" fillOpacity="0.55" />
          <path d="M132 24L122 118" stroke="#FF1493" strokeWidth="6" strokeLinecap="round" />
          <path d="M80 54H160" stroke="#DB2777" strokeWidth="4" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  if (artworkId === 'strawberry_fizz') {
    return (
      <div className="w-full h-full bg-gradient-to-br from-[#FDF2F8] via-[#FCE7F3] to-[#FFE4E6] flex items-center justify-center p-2.5">
        <svg viewBox="0 0 240 180" className="w-full h-full max-w-[140px]" fill="none">
          <ellipse cx="120" cy="150" rx="54" ry="10" fill="#FBCFE8" />
          <path d="M86 52H154L145 143C144 147 140 150 135 150H105C100 150 96 147 95 143L86 52Z" fill="#FFF1F2" stroke="#FF1493" strokeWidth="3" />
          <path d="M90 88H150L145 142C144 145 141 147 137 147H103C99 147 96 145 95 142L90 88Z" fill="#F43F5E" fillOpacity="0.72" />
          <path d="M94 128H146L144 145H96L94 128Z" fill="#BE123C" />
          <circle cx="106" cy="108" r="4" fill="#FFFFFF" fillOpacity="0.75" />
          <circle cx="128" cy="100" r="3" fill="#FFFFFF" fillOpacity="0.75" />
          <circle cx="118" cy="118" r="3.5" fill="#FFFFFF" fillOpacity="0.75" />
          {/* Garnish stroberi */}
          <path d="M148 44C156 44 162 52 158 60C155 66 147 68 144 62C140 55 142 44 148 44Z" fill="#E11D48" />
          <path d="M145 44L152 38" stroke="#16A34A" strokeWidth="3" strokeLinecap="round" />
          <path d="M112 24L118 122" stroke="#EC4899" strokeWidth="6" strokeLinecap="round" />
        </svg>
      </div>
    );
  }

  return (
    <div className="w-full h-full bg-gradient-to-br from-[#FDF2F8] to-[#FCE7F3] flex flex-col items-center justify-center gap-1.5 text-pink-500 p-2.5">
      {category === 'Minuman' ? (
        <Coffee className="w-8 h-8 stroke-[1.75]" />
      ) : (
        <UtensilsCrossed className="w-8 h-8 stroke-[1.75]" />
      )}
      <span className="text-[11px] font-medium text-pink-700">{category}</span>
    </div>
  );
}

export function ProductArtwork({
  imageUrl,
  artworkId,
  name,
  category,
  className = '',
}: ProductArtworkProps) {
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [imageUrl]);

  if (imageUrl && !imgFailed) {
    return (
      <div className={`relative w-full h-full overflow-hidden bg-pink-50 ${className}`}>
        <img
          src={imageUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
        />
      </div>
    );
  }

  return (
    <div className={`relative w-full h-full overflow-hidden ${className}`}>
      <IllustratedFood artworkId={artworkId} category={category} />
    </div>
  );
}
