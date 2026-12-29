import {
  DEFAULT_NOTIFICATION_TONE_NAME,
  DEFAULT_NOTIFICATION_TONE_URL,
  getCachedCustomNotificationToneUrl,
  getCustomNotificationToneMeta,
  normalizeOrderNotificationSettings,
  preloadCustomNotificationToneUrl,
} from './deviceNotifications';
import type { OrderNotificationSettings } from '../types';

const VOICE_MUTE_KEY = 'kayyisa_voice_muted_v1';
const NOTIFICATION_MUTE_KEY = 'kayyisa_notif_sound_muted_v1';

export type KayyisaVoiceKind =
  | 'welcome'
  | 'order_confirmed'
  | 'order_processing'
  | 'ready_for_pickup';
export type KayyisaVoiceProfile = 'child_girl' | 'adult_female';
export type CustomerOrderAlertStage = 'confirmed' | 'pickup_ready' | 'completed';
export type NotificationToneSource = 'custom' | 'default_mp3' | 'default_gojek';
export const ORDER_PROCESSING_VOICE_TEXT = 'Pesananmu sedang diproses, mohon menunggu ya';
export const ORDER_READY_FOR_PICKUP_VOICE_TEXT =
  'Pesanan kamu sudah bisa dijemput, nih. Kami tunggu ya.';

export interface VoiceConfig {
  kind: KayyisaVoiceKind;
  voiceProfile: KayyisaVoiceProfile;
  pitch: number;
  rate: number;
  text: string;
  audioUrl: string;
  chimeNotes: number[];
}

export const STUDIO_VOICE_LABEL = 'Kayyisa Studio Female (id-ID)';
export const VOICE_AUDIO_URLS: Record<KayyisaVoiceKind, string> = {
  welcome: '/assets/audio/kayyisa-welcome.mp3',
  order_confirmed: '/assets/audio/kayyisa-order-confirmed.mp3',
  order_processing: '/assets/audio/kayyisa-order-processing.mp3',
  ready_for_pickup: '/assets/audio/kayyisa-ready-for-pickup.mp3',
};

interface VoiceDebugSnapshot {
  kind: KayyisaVoiceKind;
  voiceProfile: KayyisaVoiceProfile;
  pitch: number;
  rate: number;
  lang: string;
  playbackSource?: 'studio_mp3' | 'speech_synthesis';
  audioUrl?: string;
  selectedVoiceName?: string;
  selectedVoiceLang?: string;
  text: string;
  playedAt: string;
}

interface NotificationToneDebugSnapshot {
  orderCount: number;
  latestOrderNumber?: string;
  toneSource: NotificationToneSource;
  audioUrl?: string;
  customFileName?: string;
  volume?: number;
  playedAt: string;
}

interface CustomerToneDebugSnapshot {
  stage: CustomerOrderAlertStage;
  orderNumber?: string;
  toneSource?: NotificationToneSource | 'voice_processing' | 'voice_pickup_ready';
  audioUrl?: string;
  spokenText?: string;
  playedAt: string;
}

interface ChatToneDebugSnapshot {
  threadId?: string;
  toneSource: NotificationToneSource | 'chat_chime';
  audioUrl?: string;
  playedAt: string;
}

declare global {
  interface Window {
    __kayyisaLastVoice?: VoiceDebugSnapshot;
    __kayyisaLastNotificationTone?: NotificationToneDebugSnapshot;
    __kayyisaLastCustomerTone?: CustomerToneDebugSnapshot;
    __kayyisaLastChatTone?: ChatToneDebugSnapshot;
  }
}

const VOICE_CONFIGS: Record<KayyisaVoiceKind, VoiceConfig> = {
  welcome: {
    kind: 'welcome',
    voiceProfile: 'adult_female',
    // Nada hangat & sopan menyerupai suara wanita dewasa
    pitch: 1.04,
    rate: 0.96,
    text: 'Selamat datang di Kedai Jajanan Kayyisa. Silakan masuk atau daftar akun untuk memesan jajanan favorit Anda hari ini.',
    audioUrl: VOICE_AUDIO_URLS.welcome,
    chimeNotes: [523.25, 659.25, 783.99],
  },
  order_confirmed: {
    kind: 'order_confirmed',
    voiceProfile: 'adult_female',
    // Nada hangat & tempo tenang menyerupai suara perempuan dewasa yang sopan
    pitch: 1.04,
    rate: 0.95,
    text: 'Terima kasih atas pesanan Anda di Kedai Jajanan Kayyisa. Data pesanan Anda telah kami terima, mohon kesediaannya menunggu konfirmasi dari admin kami.',
    audioUrl: VOICE_AUDIO_URLS.order_confirmed,
    chimeNotes: [587.33, 739.99, 880],
  },
  order_processing: {
    kind: 'order_processing',
    voiceProfile: 'adult_female',
    // Nada hangat & ramah untuk pelanggan saat pesanan dikonfirmasi dan mulai diproses
    pitch: 1.04,
    rate: 0.96,
    text: ORDER_PROCESSING_VOICE_TEXT,
    audioUrl: VOICE_AUDIO_URLS.order_processing,
    chimeNotes: [523.25, 659.25, 783.99, 1046.5],
  },
  ready_for_pickup: {
    kind: 'ready_for_pickup',
    voiceProfile: 'adult_female',
    // Nada ramah & ceria untuk pesanan Ambil di Tempat yang sudah siap dijemput
    pitch: 1.06,
    rate: 0.96,
    text: ORDER_READY_FOR_PICKUP_VOICE_TEXT,
    audioUrl: VOICE_AUDIO_URLS.ready_for_pickup,
    chimeNotes: [587.33, 783.99, 987.77, 1174.66],
  },
};

export function getVoiceConfig(kind: KayyisaVoiceKind): VoiceConfig {
  return VOICE_CONFIGS[kind];
}

export function getVoiceAudioUrl(kind: KayyisaVoiceKind): string {
  return VOICE_CONFIGS[kind].audioUrl;
}

let voicesPreloaded = false;
let speechGeneration = 0;
let activeVoiceAudioEl: HTMLAudioElement | null = null;
const preloadedVoiceAudioMap = new Map<string, HTMLAudioElement>();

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

function getOrCreatePreloadedVoiceAudio(url: string): HTMLAudioElement | null {
  if (typeof window === 'undefined' || typeof Audio === 'undefined') return null;
  const cached = preloadedVoiceAudioMap.get(url);
  if (cached) return cached;
  try {
    const audio = new Audio(url);
    audio.preload = 'auto';
    preloadedVoiceAudioMap.set(url, audio);
    return audio;
  } catch {
    return null;
  }
}

export function warmUpKayyisaVoice(): void {
  if (typeof window === 'undefined') return;
  // Preload audio studio perempuan agar suara sama & instan di semua perangkat
  Object.values(VOICE_AUDIO_URLS).forEach((url) => {
    const el = getOrCreatePreloadedVoiceAudio(url);
    if (el && el.readyState === 0) {
      try {
        el.load();
      } catch {
        // Abaikan jika browser membatasi preload audio
      }
    }
  });

  if (!('speechSynthesis' in window)) return;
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

export function isIndonesianVoiceDescriptor(voice: {
  name: string;
  lang: string;
  voiceURI?: string;
}): boolean {
  const normLang = String(voice.lang || '')
    .trim()
    .replace(/_/g, '-')
    .toLowerCase();
  const desc = `${voice.name || ''} ${voice.voiceURI || ''}`.toLowerCase();

  // Tolak tegas voice bahasa Inggris atau bahasa asing lain meski namanya mengandung kata umum (mis. "Female")
  if (
    /^(en|ms|zh|ja|ko|es|fr|de|ar|hi|ru|pt|nl|th|vi)(-|$)/i.test(normLang) ||
    /\b(english|inggris|melayu|malay|mandarin|japanese|korean)\b/i.test(desc)
  ) {
    return false;
  }

  // Android / HarmonyOS (termasuk Huawei MatePad) kadang memakai kode lama 'in-ID' / 'ind' selain 'id-ID'
  if (/^(id|in|ind)(-|$)/i.test(normLang)) {
    return true;
  }

  if (/\b(indones|bahasa indonesia|id-id|id_id|in-id|in_id)\b/i.test(desc)) {
    return true;
  }

  return false;
}

export function pickVoiceDescriptorMatch(
  voices: ReadonlyArray<{ name: string; lang: string; voiceURI?: string }>,
  voiceProfile: KayyisaVoiceProfile
): number {
  if (!voices.length) return -1;

  const indexed = voices.map((v, idx) => ({ v, idx }));
  const idVoices = indexed.filter(({ v }) => isIndonesianVoiceDescriptor(v));

  // KRITIS: Jangan pernah jatuh kembali ke voice bahasa Inggris/non-Indonesia!
  // Jika sistem belum melaporkan voice Indonesia spesifik, biarkan browser memakai `utterance.lang = 'id-ID'`.
  if (idVoices.length === 0) {
    return -1;
  }

  if (voiceProfile === 'adult_female') {
    const excludeChildOrMale = /(child|anak|kid|girl|boy|ardhika|pria|laki|\bmale\b)/i;
    const politeAdultFemaleHints =
      /(damayanti|gadis|sari|ayu|putri|ibu|woman|female|perempuan|google bahasa indonesia|ind-x-ind|id-id-x-)/i;

    const preferredAdult = idVoices.find(({ v }) => {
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

  const preferredCute = idVoices.find(({ v }) =>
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

export interface GojekToneStep {
  freq: number;
  offset: number;
  duration: number;
  gain: number;
  wave: OscillatorType;
}

const DEFAULT_GOJEK_TONE_SEQUENCE: ReadonlyArray<GojekToneStep> = [
  // Bass punch awal untuk proyeksi keras di speaker HP/laptop
  { freq: 196.0, offset: 0.0, duration: 0.14, gain: 0.45, wave: 'triangle' },
  { freq: 392.0, offset: 0.24, duration: 0.18, gain: 0.45, wave: 'triangle' },
  { freq: 392.0, offset: 0.54, duration: 0.24, gain: 0.5, wave: 'triangle' },
  // Arpeggio cepat pembuka heboh (G5 -> B5 -> D6 -> G6)
  { freq: 783.99, offset: 0.0, duration: 0.12, gain: 0.42, wave: 'square' },
  { freq: 987.77, offset: 0.07, duration: 0.12, gain: 0.42, wave: 'square' },
  { freq: 1174.66, offset: 0.14, duration: 0.14, gain: 0.46, wave: 'triangle' },
  { freq: 1567.98, offset: 0.22, duration: 0.2, gain: 0.58, wave: 'triangle' },
  // Aksen bel ganda khas notifikasi order masuk yang mendesak & ceria
  { freq: 1318.51, offset: 0.36, duration: 0.14, gain: 0.48, wave: 'square' },
  { freq: 1567.98, offset: 0.36, duration: 0.16, gain: 0.42, wave: 'sine' },
  { freq: 1174.66, offset: 0.45, duration: 0.12, gain: 0.44, wave: 'triangle' },
  // Klimaks chord tinggi keras + ring kedua
  { freq: 1567.98, offset: 0.54, duration: 0.36, gain: 0.62, wave: 'square' },
  { freq: 1975.53, offset: 0.54, duration: 0.38, gain: 0.48, wave: 'triangle' },
  { freq: 2349.32, offset: 0.56, duration: 0.42, gain: 0.44, wave: 'sine' },
  // Echo ring penyambung agar tidak terlewat
  { freq: 1174.66, offset: 0.88, duration: 0.13, gain: 0.44, wave: 'triangle' },
  { freq: 1567.98, offset: 0.96, duration: 0.44, gain: 0.58, wave: 'square' },
  { freq: 2349.32, offset: 0.96, duration: 0.48, gain: 0.4, wave: 'sine' },
];

export function getDefaultGojekToneSteps(): ReadonlyArray<GojekToneStep> {
  return DEFAULT_GOJEK_TONE_SEQUENCE;
}

const CUSTOMER_STAGE_TONE_STEPS: Record<CustomerOrderAlertStage, ReadonlyArray<GojekToneStep>> = {
  confirmed: [
    // Melodi cerah 3 nada tanda pesanan mulai diproses admin
    { freq: 523.25, offset: 0.0, duration: 0.14, gain: 0.26, wave: 'triangle' },
    { freq: 659.25, offset: 0.11, duration: 0.15, gain: 0.3, wave: 'triangle' },
    { freq: 783.99, offset: 0.22, duration: 0.24, gain: 0.34, wave: 'sine' },
    { freq: 1046.5, offset: 0.34, duration: 0.32, gain: 0.32, wave: 'sine' },
  ],
  pickup_ready: [
    // Melodi hangat & ceria tanda pesanan sudah siap dijemput di kedai
    { freq: 587.33, offset: 0.0, duration: 0.13, gain: 0.24, wave: 'triangle' },
    { freq: 783.99, offset: 0.11, duration: 0.14, gain: 0.28, wave: 'triangle' },
    { freq: 987.77, offset: 0.22, duration: 0.22, gain: 0.32, wave: 'sine' },
    { freq: 1174.66, offset: 0.34, duration: 0.3, gain: 0.3, wave: 'sine' },
  ],
  completed: [
    // Fanfare ceria ganda tanda pesanan sudah selesai dan siap diambil / diantar
    { freq: 587.33, offset: 0.0, duration: 0.13, gain: 0.3, wave: 'triangle' },
    { freq: 783.99, offset: 0.1, duration: 0.13, gain: 0.32, wave: 'triangle' },
    { freq: 987.77, offset: 0.2, duration: 0.16, gain: 0.36, wave: 'sine' },
    { freq: 1174.66, offset: 0.31, duration: 0.28, gain: 0.4, wave: 'triangle' },
    { freq: 1567.98, offset: 0.48, duration: 0.36, gain: 0.38, wave: 'sine' },
    { freq: 1174.66, offset: 0.48, duration: 0.32, gain: 0.28, wave: 'triangle' },
  ],
};

export function getCustomerOrderToneSteps(
  stage: CustomerOrderAlertStage
): ReadonlyArray<GojekToneStep> {
  return CUSTOMER_STAGE_TONE_STEPS[stage];
}

export function getCustomerStageNotificationText(
  stage: CustomerOrderAlertStage
): string | null {
  if (stage === 'confirmed') return ORDER_PROCESSING_VOICE_TEXT;
  if (stage === 'pickup_ready') return ORDER_READY_FOR_PICKUP_VOICE_TEXT;
  return null;
}

let activeCustomAudioEl: HTMLAudioElement | null = null;

export function resolveNotificationTonePlan(params: {
  hasCustomMeta: boolean;
  cachedCustomUrl: string | null;
  notificationSettings?: Partial<OrderNotificationSettings> | null;
}): {
  source: NotificationToneSource;
  audioUrl?: string;
  label: string;
  volume: number;
} {
  const norm = normalizeOrderNotificationSettings(params.notificationSettings);
  if (params.hasCustomMeta && params.cachedCustomUrl) {
    return {
      source: 'custom',
      audioUrl: params.cachedCustomUrl,
      label: 'Nada Custom Upload',
      volume: norm.toneVolume,
    };
  }
  if (norm.defaultToneMode === 'gojek_synth') {
    return {
      source: 'default_gojek',
      label: 'Nada Bawaan Keras (Gojek Synth)',
      volume: norm.toneVolume,
    };
  }
  return {
    source: 'default_mp3',
    audioUrl: DEFAULT_NOTIFICATION_TONE_URL,
    label: DEFAULT_NOTIFICATION_TONE_NAME,
    volume: norm.toneVolume,
  };
}

function playToneSequence(steps: ReadonlyArray<GojekToneStep>, masterVolume = 0.95): boolean {
  if (typeof window === 'undefined') return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return false;

  try {
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {});
    }

    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.setValueAtTime(-18, ctx.currentTime);
    compressor.knee.setValueAtTime(12, ctx.currentTime);
    compressor.ratio.setValueAtTime(8, ctx.currentTime);
    compressor.attack.setValueAtTime(0.002, ctx.currentTime);
    compressor.release.setValueAtTime(0.12, ctx.currentTime);

    const masterGain = ctx.createGain();
    masterGain.gain.setValueAtTime(Math.max(0.05, Math.min(1, masterVolume)), ctx.currentTime);

    compressor.connect(masterGain);
    masterGain.connect(ctx.destination);

    const now = ctx.currentTime;
    let maxEnd = 1.0;

    steps.forEach(({ freq, offset, duration, gain: peakGain, wave }) => {
      const osc = ctx.createOscillator();
      const noteGain = ctx.createGain();
      osc.type = wave;
      osc.frequency.setValueAtTime(freq, now + offset);

      noteGain.gain.setValueAtTime(0.0001, now + offset);
      noteGain.gain.exponentialRampToValueAtTime(peakGain, now + offset + 0.012);
      noteGain.gain.exponentialRampToValueAtTime(0.0001, now + offset + duration);

      osc.connect(noteGain);
      noteGain.connect(compressor);
      osc.start(now + offset);
      osc.stop(now + offset + duration + 0.03);
      maxEnd = Math.max(maxEnd, offset + duration + 0.25);
    });

    window.setTimeout(() => {
      void ctx.close().catch(() => {});
    }, Math.round(maxEnd * 1000) + 150);

    return true;
  } catch {
    return false;
  }
}

export function playDefaultGojekOrderTone(volume = 0.95): boolean {
  if (typeof window === 'undefined') return false;

  try {
    navigator.vibrate?.([220, 80, 220, 80, 360]);
  } catch {
    // Abaikan jika browser membatasi vibration API
  }

  return playToneSequence(DEFAULT_GOJEK_TONE_SEQUENCE, volume);
}

function tryPlayAudioUrl(
  url: string,
  volume: number,
  onFallback?: () => void
): boolean {
  try {
    if (activeCustomAudioEl) {
      activeCustomAudioEl.pause();
      activeCustomAudioEl.currentTime = 0;
    }
    const audio = new Audio(url);
    audio.volume = Math.max(0.1, Math.min(1, volume));
    activeCustomAudioEl = audio;
    const playPromise = audio.play();
    if (playPromise && typeof playPromise.catch === 'function') {
      playPromise.catch(() => {
        onFallback?.();
      });
    }
    return true;
  } catch {
    return false;
  }
}

export function playCustomerOrderNotificationSound(
  stage: CustomerOrderAlertStage,
  options?: {
    orderNumber?: string;
    notificationSettings?: Partial<OrderNotificationSettings> | null;
    force?: boolean;
  }
): boolean {
  if (typeof window === 'undefined') return false;
  const norm = normalizeOrderNotificationSettings(options?.notificationSettings);
  if (!options?.force && (isNotificationSoundMuted() || !norm.customerOrderToneEnabled)) {
    return false;
  }

  if (stage === 'confirmed' || stage === 'pickup_ready') {
    const voiceKind: KayyisaVoiceKind =
      stage === 'pickup_ready' ? 'ready_for_pickup' : 'order_processing';
    const voiceConfig = getVoiceConfig(voiceKind);
    try {
      if (activeCustomAudioEl) {
        activeCustomAudioEl.pause();
        activeCustomAudioEl.currentTime = 0;
      }
      navigator.vibrate?.(stage === 'pickup_ready' ? [180, 60, 180, 60, 220] : [140, 60, 140]);
    } catch {
      // Abaikan jika browser membatasi audio/vibration API
    }

    window.__kayyisaLastCustomerTone = {
      stage,
      orderNumber: options?.orderNumber,
      toneSource: stage === 'pickup_ready' ? 'voice_pickup_ready' : 'voice_processing',
      audioUrl: voiceConfig.audioUrl,
      spokenText: voiceConfig.text,
      playedAt: new Date().toISOString(),
    };

    // Chime lembut singkat pengantar agar suara manusia terdengar jernih
    playToneSequence(CUSTOMER_STAGE_TONE_STEPS[stage], 0.18 * norm.toneVolume);
    speakVoiceConfig(voiceConfig, {
      volume: Math.max(0.25, Math.min(1, norm.toneVolume)),
    });
    return true;
  }

  const customMeta = getCustomNotificationToneMeta();
  const cachedCustomUrl = getCachedCustomNotificationToneUrl();
  const plan = resolveNotificationTonePlan({
    hasCustomMeta: Boolean(customMeta),
    cachedCustomUrl,
    notificationSettings: norm,
  });

  window.__kayyisaLastCustomerTone = {
    stage,
    orderNumber: options?.orderNumber,
    toneSource: plan.source,
    playedAt: new Date().toISOString(),
  };

  try {
    navigator.vibrate?.([180, 70, 240]);
  } catch {
    // Abaikan jika browser membatasi vibration API
  }

  if (plan.audioUrl && tryPlayAudioUrl(plan.audioUrl, plan.volume, () => {
    playToneSequence(CUSTOMER_STAGE_TONE_STEPS[stage], 0.85 * norm.toneVolume);
  })) {
    return true;
  }

  return playToneSequence(CUSTOMER_STAGE_TONE_STEPS[stage], 0.85 * norm.toneVolume);
}

export function playChatNotificationSound(options?: {
  threadId?: string;
  force?: boolean;
  notificationSettings?: Partial<OrderNotificationSettings> | null;
}): boolean {
  if (typeof window === 'undefined') return false;
  const norm = normalizeOrderNotificationSettings(options?.notificationSettings);
  if (!options?.force && (isNotificationSoundMuted() || !norm.chatToneEnabled)) {
    return false;
  }

  const customMeta = getCustomNotificationToneMeta();
  const cachedCustomUrl = getCachedCustomNotificationToneUrl();
  const plan = resolveNotificationTonePlan({
    hasCustomMeta: Boolean(customMeta),
    cachedCustomUrl,
    notificationSettings: norm,
  });

  const fallbackChatChime = () => {
    playToneSequence(
      [
        { freq: 659.25, offset: 0.0, duration: 0.12, gain: 0.24, wave: 'sine' },
        { freq: 880.0, offset: 0.1, duration: 0.2, gain: 0.28, wave: 'triangle' },
      ],
      0.8 * norm.toneVolume
    );
  };

  window.__kayyisaLastChatTone = {
    threadId: options?.threadId,
    toneSource: plan.audioUrl ? plan.source : 'chat_chime',
    audioUrl: plan.audioUrl,
    playedAt: new Date().toISOString(),
  };

  try {
    navigator.vibrate?.([120, 50, 120]);
  } catch {
    // Abaikan
  }

  if (plan.audioUrl && tryPlayAudioUrl(plan.audioUrl, plan.volume, fallbackChatChime)) {
    return true;
  }

  fallbackChatChime();
  return true;
}

export function playOrderNotificationSound(options?: {
  force?: boolean;
  orderCount?: number;
  latestOrderNumber?: string;
  notificationSettings?: Partial<OrderNotificationSettings> | null;
}): boolean {
  if (typeof window === 'undefined') return false;
  const norm = normalizeOrderNotificationSettings(options?.notificationSettings);
  if (!options?.force && (isNotificationSoundMuted() || !norm.orderToneEnabled)) {
    return false;
  }

  const customMeta = getCustomNotificationToneMeta();
  const cachedCustomUrl = getCachedCustomNotificationToneUrl();

  const snapshotBase = {
    orderCount: options?.orderCount ?? 1,
    latestOrderNumber: options?.latestOrderNumber,
    volume: norm.toneVolume,
    playedAt: new Date().toISOString(),
  };

  const triggerVibration = () => {
    try {
      navigator.vibrate?.([220, 80, 220, 80, 360]);
    } catch {
      // Abaikan
    }
  };

  const tryPlayCustomAudio = (url: string): boolean => {
    triggerVibration();
    const ok = tryPlayAudioUrl(url, norm.toneVolume, () => {
      if (norm.defaultToneMode === 'gojek_synth') {
        playDefaultGojekOrderTone(norm.toneVolume);
      } else {
        tryPlayAudioUrl(DEFAULT_NOTIFICATION_TONE_URL, norm.toneVolume, () => {
          playDefaultGojekOrderTone(norm.toneVolume);
        });
      }
    });
    if (!ok) return false;
    window.__kayyisaLastNotificationTone = {
      ...snapshotBase,
      toneSource: 'custom',
      audioUrl: url,
      customFileName: customMeta?.fileName,
    };
    return true;
  };

  if (customMeta && cachedCustomUrl && tryPlayCustomAudio(cachedCustomUrl)) {
    return true;
  }

  if (customMeta && !cachedCustomUrl) {
    window.__kayyisaLastNotificationTone = {
      ...snapshotBase,
      toneSource: 'custom',
      customFileName: customMeta.fileName,
    };
    void preloadCustomNotificationToneUrl().then((loadedUrl) => {
      if (!loadedUrl || !tryPlayCustomAudio(loadedUrl)) {
        if (norm.defaultToneMode === 'gojek_synth') {
          playDefaultGojekOrderTone(norm.toneVolume);
        } else {
          tryPlayAudioUrl(DEFAULT_NOTIFICATION_TONE_URL, norm.toneVolume, () => {
            playDefaultGojekOrderTone(norm.toneVolume);
          });
        }
      }
    });
    return true;
  }

  if (norm.defaultToneMode === 'gojek_synth') {
    window.__kayyisaLastNotificationTone = {
      ...snapshotBase,
      toneSource: 'default_gojek',
    };
    return playDefaultGojekOrderTone(norm.toneVolume);
  }

  // Default aplikasi: gunakan musik MP3 yang diunggah user ("Pesan Masuk Kayyisa")
  triggerVibration();
  const playedDefaultMp3 = tryPlayAudioUrl(
    DEFAULT_NOTIFICATION_TONE_URL,
    norm.toneVolume,
    () => {
      playDefaultGojekOrderTone(norm.toneVolume);
    }
  );
  if (playedDefaultMp3) {
    window.__kayyisaLastNotificationTone = {
      ...snapshotBase,
      toneSource: 'default_mp3',
      audioUrl: DEFAULT_NOTIFICATION_TONE_URL,
      customFileName: DEFAULT_NOTIFICATION_TONE_NAME,
    };
    return true;
  }

  window.__kayyisaLastNotificationTone = {
    ...snapshotBase,
    toneSource: 'default_gojek',
  };
  return playDefaultGojekOrderTone(norm.toneVolume);
}

function speakViaSpeechSynthesisFallback(
  config: VoiceConfig,
  currentGen: number,
  volume: number,
  onStarted?: () => void
): boolean {
  if (!('speechSynthesis' in window)) {
    return false;
  }

  const speakWithVoices = () => {
    if (currentGen !== speechGeneration) return;
    try {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(config.text);
      utterance.lang = 'id-ID';
      utterance.pitch = config.pitch;
      utterance.rate = config.rate;
      utterance.volume = volume;

      const voices = window.speechSynthesis.getVoices();
      const selected = pickIndonesianVoice(voices, config.voiceProfile);
      if (selected) {
        utterance.voice = selected;
        utterance.lang = selected.lang || 'id-ID';
      }

      window.__kayyisaLastVoice = {
        kind: config.kind,
        voiceProfile: config.voiceProfile,
        pitch: config.pitch,
        rate: config.rate,
        lang: utterance.lang,
        playbackSource: 'speech_synthesis',
        selectedVoiceName: selected?.name,
        selectedVoiceLang: selected?.lang,
        text: config.text,
        playedAt: new Date().toISOString(),
      };

      utterance.onstart = () => {
        onStarted?.();
      };

      window.speechSynthesis.speak(utterance);
    } catch {
      // Abaikan jika speechSynthesis dibatasi
    }
  };

  try {
    const initialVoices = window.speechSynthesis.getVoices();
    if (initialVoices.length > 0) {
      speakWithVoices();
    } else {
      // Pada tablet Huawei MatePad / Android WebView, daftar voice sering terlambat dimuat beberapa ms
      let done = false;
      const finish = () => {
        if (done) return;
        done = true;
        window.speechSynthesis.removeEventListener('voiceschanged', finish);
        speakWithVoices();
      };
      window.speechSynthesis.addEventListener('voiceschanged', finish, { once: true });
      window.setTimeout(finish, 260);
    }
    return true;
  } catch {
    return false;
  }
}

function stopActiveVoicePlayback(): void {
  if (activeVoiceAudioEl) {
    try {
      activeVoiceAudioEl.pause();
      activeVoiceAudioEl.currentTime = 0;
    } catch {
      // Abaikan
    }
    activeVoiceAudioEl = null;
  }
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Abaikan
    }
  }
}

function speakVoiceConfig(
  config: VoiceConfig,
  options?: { volume?: number; onStarted?: () => void }
): boolean {
  const currentGen = ++speechGeneration;
  const volume = Math.max(0.1, Math.min(1, options?.volume ?? 1));

  stopActiveVoicePlayback();

  window.__kayyisaLastVoice = {
    kind: config.kind,
    voiceProfile: config.voiceProfile,
    pitch: config.pitch,
    rate: config.rate,
    lang: 'id-ID',
    playbackSource: 'studio_mp3',
    audioUrl: config.audioUrl,
    selectedVoiceName: STUDIO_VOICE_LABEL,
    selectedVoiceLang: 'id-ID',
    text: config.text,
    playedAt: new Date().toISOString(),
  };

  // Utamakan rekaman audio studio manusia agar suara 100% sama & natural di semua perangkat
  const audio = getOrCreatePreloadedVoiceAudio(config.audioUrl);
  if (audio) {
    try {
      audio.currentTime = 0;
      audio.volume = volume;
      activeVoiceAudioEl = audio;

      let startedNotified = false;
      const notifyStarted = () => {
        if (startedNotified || currentGen !== speechGeneration) return;
        startedNotified = true;
        options?.onStarted?.();
      };

      audio.onplaying = notifyStarted;
      audio.onended = () => {
        if (activeVoiceAudioEl === audio) {
          activeVoiceAudioEl = null;
        }
      };

      const playPromise = audio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch((err: unknown) => {
          if (currentGen !== speechGeneration) return;
          const errName =
            err && typeof err === 'object' && 'name' in err
              ? String((err as { name?: unknown }).name || '')
              : '';
          // Jangan jatuh ke suara bot saat autoplay diblokir atau dibatalkan oleh pemutaran baru
          if (errName === 'NotAllowedError' || errName === 'AbortError') {
            return;
          }
          speakViaSpeechSynthesisFallback(config, currentGen, volume, options?.onStarted);
        });
      }
      return true;
    } catch {
      // Lanjut ke fallback hanya jika Audio API benar-benar gagal
    }
  }

  return speakViaSpeechSynthesisFallback(config, currentGen, volume, options?.onStarted);
}

export function playKayyisaVoice(
  kind: KayyisaVoiceKind,
  options?: { force?: boolean; onStarted?: () => void }
): boolean {
  if (typeof window === 'undefined') return false;
  if (!options?.force && isVoiceMuted()) return false;

  const config = getVoiceConfig(kind);
  playSweetChime(config);
  return speakVoiceConfig(config, { onStarted: options?.onStarted });
}

export function stopKayyisaVoice(): void {
  speechGeneration += 1;
  stopActiveVoicePlayback();
}
