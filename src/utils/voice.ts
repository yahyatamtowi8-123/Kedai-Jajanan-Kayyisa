const VOICE_MUTE_KEY = 'kayyisa_voice_muted_v1';
const NOTIFICATION_MUTE_KEY = 'kayyisa_notif_sound_muted_v1';

export type KayyisaVoiceKind = 'welcome' | 'order_confirmed';
export type KayyisaVoiceProfile = 'child_girl' | 'adult_female';

export interface VoiceConfig {
  kind: KayyisaVoiceKind;
  voiceProfile: KayyisaVoiceProfile;
  pitch: number;
  rate: number;
  text: string;
  chimeNotes: number[];
}

interface VoiceDebugSnapshot {
  kind: KayyisaVoiceKind;
  voiceProfile: KayyisaVoiceProfile;
  pitch: number;
  rate: number;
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

const VOICE_CONFIGS: Record<KayyisaVoiceKind, VoiceConfig> = {
  welcome: {
    kind: 'welcome',
    voiceProfile: 'adult_female',
    // Nada hangat & sopan menyerupai suara wanita dewasa
    pitch: 1.06,
    rate: 0.97,
    text: 'Selamat datang di Kedai Jajanan Kayyisa. Silakan masuk atau daftar akun untuk memesan jajanan favorit Anda hari ini.',
    chimeNotes: [523.25, 659.25, 783.99],
  },
  order_confirmed: {
    kind: 'order_confirmed',
    voiceProfile: 'adult_female',
    // Nada hangat & tempo tenang menyerupai suara perempuan dewasa yang sopan
    pitch: 1.05,
    rate: 0.96,
    text: 'Terima kasih atas pesanan Anda di Kedai Jajanan Kayyisa. Data pesanan Anda telah kami terima, mohon kesediaannya menunggu konfirmasi dari admin kami.',
    chimeNotes: [587.33, 739.99, 880],
  },
};

export function getVoiceConfig(kind: KayyisaVoiceKind): VoiceConfig {
  return VOICE_CONFIGS[kind];
}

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

export function pickVoiceDescriptorMatch(
  voices: ReadonlyArray<{ name: string; lang: string; voiceURI?: string }>,
  voiceProfile: KayyisaVoiceProfile
): number {
  if (!voices.length) return -1;

  const indexed = voices.map((v, idx) => ({ v, idx }));
  const idVoices = indexed.filter(({ v }) => v.lang.toLowerCase().startsWith('id'));
  const pool = idVoices.length > 0 ? idVoices : indexed;

  if (voiceProfile === 'adult_female') {
    const excludeChildOrMale = /(child|anak|kid|girl|boy|ardhika|pria|laki|\bmale\b)/i;
    const politeAdultFemaleHints =
      /(damayanti|gadis|sari|ayu|putri|ibu|woman|female|perempuan|google bahasa indonesia)/i;

    const preferredAdult = pool.find(({ v }) => {
      const desc = `${v.name} ${v.voiceURI || ''}`;
      return politeAdultFemaleHints.test(desc) && !excludeChildOrMale.test(desc);
    });
    if (preferredAdult) return preferredAdult.idx;

    const nonChildNonMaleId = idVoices.find(
      ({ v }) => !excludeChildOrMale.test(`${v.name} ${v.voiceURI || ''}`)
    );
    if (nonChildNonMaleId) return nonChildNonMaleId.idx;

    return idVoices[0]?.idx ?? -1;
  }

  const cuteGirlHints =
    /(gadis|putri|ayu|girl|child|anak|damayanti|siti|sari|female|perempuan|google bahasa indonesia)/i;

  const preferredCute = pool.find(({ v }) =>
    cuteGirlHints.test(`${v.name} ${v.voiceURI || ''}`)
  );
  if (preferredCute) return preferredCute.idx;

  return idVoices[0]?.idx ?? -1;
}

function pickIndonesianVoice(
  voices: SpeechSynthesisVoice[],
  voiceProfile: KayyisaVoiceProfile
): SpeechSynthesisVoice | null {
  const idx = pickVoiceDescriptorMatch(voices, voiceProfile);
  return idx >= 0 ? voices[idx] : null;
}

function playSweetChime(config: VoiceConfig): void {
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
    const notes = config.chimeNotes;
    const now = ctx.currentTime;
    const stepDelay = config.voiceProfile === 'adult_female' ? 0.11 : 0.085;

    notes.forEach((freq, index) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = config.voiceProfile === 'adult_female' ? 'sine' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + index * stepDelay);

      gain.gain.setValueAtTime(0.0001, now + index * stepDelay);
      gain.gain.exponentialRampToValueAtTime(
        config.voiceProfile === 'adult_female' ? 0.06 : 0.08,
        now + index * stepDelay + 0.02
      );
      gain.gain.exponentialRampToValueAtTime(0.0001, now + index * stepDelay + 0.34);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + index * stepDelay);
      osc.stop(now + index * stepDelay + 0.36);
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

  const config = getVoiceConfig(kind);
  window.__kayyisaLastVoice = {
    kind: config.kind,
    voiceProfile: config.voiceProfile,
    pitch: config.pitch,
    rate: config.rate,
    text: config.text,
    playedAt: new Date().toISOString(),
  };

  playSweetChime(config);

  if (!('speechSynthesis' in window)) {
    return false;
  }

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(config.text);
    utterance.lang = 'id-ID';
    utterance.pitch = config.pitch;
    utterance.rate = config.rate;
    utterance.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const selected = pickIndonesianVoice(voices, config.voiceProfile);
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
