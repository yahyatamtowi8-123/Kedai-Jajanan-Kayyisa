const VOICE_MUTE_KEY = 'kayyisa_voice_muted_v1';
const NOTIFICATION_MUTE_KEY = 'kayyisa_notif_sound_muted_v1';

export type KayyisaVoiceKind = 'welcome' | 'order_confirmed';

interface VoiceDebugSnapshot {
  kind: KayyisaVoiceKind;
  text: string;
  playedAt: string;
}

interface NotificationToneDebugSnapshot {
  orderCount: number;
  latestOrderNumber?: string;
  playedAt: string;
}

declare global {
  interface Window {
    __kayyisaLastVoice?: VoiceDebugSnapshot;
    __kayyisaLastNotificationTone?: NotificationToneDebugSnapshot;
  }
}

const VOICE_SCRIPTS: Record<KayyisaVoiceKind, string> = {
  welcome:
    'Halo Kakak! Selamat datang di Kedai Jajanan Kayyisa! Yuk pilih jajanan favoritmu hari ini!',
  order_confirmed:
    'Yeay, terima kasih ya Kak! Pesanan kamu sudah diterima, mohon ditunggu konfirmasi dari admin Kedai Jajanan Kayyisa ya!',
};

let voicesPreloaded = false;

export function isVoiceMuted(): boolean {
  try {
    return window.localStorage.getItem(VOICE_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setVoiceMuted(muted: boolean): void {
  try {
    if (muted) {
      window.localStorage.setItem(VOICE_MUTE_KEY, '1');
    } else {
      window.localStorage.removeItem(VOICE_MUTE_KEY);
    }
  } catch {
    // Abaikan jika storage terbatas
  }
}

export function isNotificationSoundMuted(): boolean {
  try {
    return window.localStorage.getItem(NOTIFICATION_MUTE_KEY) === '1';
  } catch {
    return false;
  }
}

export function setNotificationSoundMuted(muted: boolean): void {
  try {
    if (muted) {
      window.localStorage.setItem(NOTIFICATION_MUTE_KEY, '1');
    } else {
      window.localStorage.removeItem(NOTIFICATION_MUTE_KEY);
    }
  } catch {
    // Abaikan jika storage terbatas
  }
}

export function warmUpKayyisaVoice(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    const load = () => {
      window.speechSynthesis.getVoices();
      voicesPreloaded = true;
    };
    load();
    if (!voicesPreloaded || window.speechSynthesis.getVoices().length === 0) {
      window.speechSynthesis.addEventListener('voiceschanged', load, { once: true });
    }
  } catch {
    // Abaikan jika browser membatasi SpeechSynthesis
  }
}

function pickCuteIndonesianVoice(voices: SpeechSynthesisVoice[]): SpeechSynthesisVoice | null {
  if (!voices.length) return null;
  const idVoices = voices.filter((v) => v.lang.toLowerCase().startsWith('id'));
  const pool = idVoices.length > 0 ? idVoices : voices;

  const cuteFemaleHints =
    /(gadis|damayanti|putri|siti|ayu|sari|female|perempuan|girl|child|anak|google bahasa indonesia)/i;

  const preferred = pool.find((v) => cuteFemaleHints.test(`${v.name} ${v.voiceURI}`));
  if (preferred) return preferred;

  return idVoices[0] || null;
}

function playSweetChime(kind: KayyisaVoiceKind): void {
  if (typeof window === 'undefined') return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }
    const notes =
      kind === 'welcome' ? [523.25, 659.25, 783.99, 1046.5] : [659.25, 783.99, 1046.5, 1318.5];
    const now = ctx.currentTime;

    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + index * 0.085);

      gain.gain.setValueAtTime(0.0001, now + index * 0.085);
      gain.gain.exponentialRampToValueAtTime(0.08, now + index * 0.085 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * 0.085 + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + index * 0.085);
      osc.stop(now + index * 0.085 + 0.36);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1200);
  } catch {
    // Abaikan jika audio context diblokir autoplay policy
  }
}

export function playOrderNotificationSound(options?: {
  force?: boolean;
  orderCount?: number;
  latestOrderNumber?: string;
}): boolean {
  if (typeof window === 'undefined') return false;
  if (!options?.force && isNotificationSoundMuted()) return false;

  window.__kayyisaLastNotificationTone = {
    orderCount: options?.orderCount ?? 1,
    latestOrderNumber: options?.latestOrderNumber,
    playedAt: new Date().toISOString(),
  };

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    // Nada notifikasi pesanan masuk: ding-dong-ding ceria khas kasir kedai
    const chimeNotes = [
      { freq: 880, offset: 0, duration: 0.24 },
      { freq: 1174.66, offset: 0.12, duration: 0.28 },
      { freq: 1567.98, offset: 0.24, duration: 0.42 },
    ];
    const now = ctx.currentTime;

    chimeNotes.forEach(({ freq, offset, duration }) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + offset);

      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.14, now + offset + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.04);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 1400);

    return true;
  } catch {
    return false;
  }
}

export function playKayyisaVoice(
  kind: KayyisaVoiceKind,
  options?: { force?: boolean; onStarted?: () => void }
): boolean {
  if (typeof window === 'undefined') return false;
  if (!options?.force && isVoiceMuted()) return false;

  const text = VOICE_SCRIPTS[kind];
  window.__kayyisaLastVoice = {
    kind,
    text,
    playedAt: new Date().toISOString(),
  };

  playSweetChime(kind);

  if (!('speechSynthesis' in window)) {
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'id-ID';
    // Nada tinggi & ceria menyerupai suara anak kecil perempuan yang imut
    utterance.pitch = 1.72;
    utterance.rate = 1.05;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const selected = pickCuteIndonesianVoice(voices);
    if (selected) {
      utterance.voice = selected;
    }

    let started = false;
    utterance.onstart = () => {
      started = true;
      options?.onStarted?.();
    };

    window.speechSynthesis.speak(utterance);
    return started || true;
  } catch {
    return false;
  }
}

export function stopKayyisaVoice(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Abaikan
  }
}
