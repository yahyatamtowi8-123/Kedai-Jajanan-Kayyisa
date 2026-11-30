export function AnimatedBackground() {
  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
    >
      {/* Gradien pastel lembut dasar */}
      <div className="absolute inset-0 bg-gradient-to-br from-[#FFF9FC] via-white to-[#FDF2F8]" />

      {/* Polkadot halus ala identitas Kayyisa */}
      <div
        className="absolute inset-0 opacity-[0.22]"
        style={{
          backgroundImage: 'radial-gradient(#F472B6 1px, transparent 1px)',
          backgroundSize: '28px 28px',
        }}
      />

      {/* Orb radial gradien GPU-composited (tanpa filter blur berat) */}
      <div
        className="animate-kayyisa-float absolute -top-24 -left-24 w-80 h-80 sm:w-[420px] sm:h-[420px] rounded-full"
        style={{
          background:
            'radial-gradient(circle, rgba(255, 20, 147, 0.16) 0%, rgba(244, 114, 182, 0.08) 45%, transparent 72%)',
        }}
      />

      <div
        className="animate-kayyisa-float-reverse absolute top-1/3 -right-28 w-80 h-80 sm:w-[440px] sm:h-[440px] rounded-full"
        style={{
          animationDelay: '-4s',
          background:
            'radial-gradient(circle, rgba(244, 63, 94, 0.14) 0%, rgba(251, 207, 232, 0.22) 48%, transparent 72%)',
        }}
      />

      <div
        className="animate-kayyisa-float absolute -bottom-28 left-1/4 w-72 h-72 sm:w-96 sm:h-96 rounded-full"
        style={{
          animationDelay: '-7s',
          background:
            'radial-gradient(circle, rgba(244, 114, 182, 0.18) 0%, rgba(252, 231, 243, 0.35) 50%, transparent 75%)',
        }}
      />

      {/* Aksen bintang & hati melayang ringan */}
      <svg
        viewBox="0 0 24 24"
        className="animate-kayyisa-sparkle absolute top-20 left-[12%] w-6 h-6 text-[#FF1493]/35"
        fill="currentColor"
      >
        <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z" />
      </svg>

      <svg
        viewBox="0 0 24 24"
        className="animate-kayyisa-sparkle absolute top-40 right-[14%] w-5 h-5 text-pink-400/40"
        style={{ animationDelay: '-2.5s' }}
        fill="currentColor"
      >
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>

      <svg
        viewBox="0 0 24 24"
        className="animate-kayyisa-sparkle absolute bottom-28 left-[18%] w-5 h-5 text-amber-400/45"
        style={{ animationDelay: '-5s' }}
        fill="currentColor"
      >
        <path d="M12 2l2.4 6.6L21 11l-6.6 2.4L12 20l-2.4-6.6L3 11l6.6-2.4L12 2z" />
      </svg>

      <svg
        viewBox="0 0 24 24"
        className="animate-kayyisa-sparkle absolute bottom-24 right-[18%] w-6 h-6 text-[#FF1493]/30"
        style={{ animationDelay: '-3.5s' }}
        fill="currentColor"
      >
        <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
      </svg>
    </div>
  );
}
