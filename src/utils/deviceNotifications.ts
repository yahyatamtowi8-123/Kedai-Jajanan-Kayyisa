const DEVICE_NOTIF_ENABLED_KEY = 'kayyisa_device_notif_enabled_v1';
const CUSTOM_TONE_META_KEY = 'kayyisa_custom_notif_tone_meta_v1';
const CUSTOM_TONE_FALLBACK_DATA_KEY = 'kayyisa_custom_notif_tone_data_v1';
const IDB_NAME = 'kayyisa_admin_audio_db';
const IDB_STORE = 'tones';
const IDB_CUSTOM_KEY = 'custom_order_tone';

export const MAX_CUSTOM_AUDIO_BYTES = 5 * 1024 * 1024; // 5 MB

const ALLOWED_AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'ogg',
  'm4a',
  'aac',
  'opus',
  'webm',
  'flac',
]);

export type DeviceNotificationPermissionState =
  | 'granted'
  | 'denied'
  | 'default'
  | 'unsupported';

export interface CustomNotificationToneMeta {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface DeviceOrderNotificationPayload {
  title: string;
  body: string;
  orderNumber?: string;
  tag?: string;
}

let cachedCustomToneUrl: string | null = null;
let cachedCustomToneIsObjectUrl = false;
let swRegistrationPromise: Promise<ServiceWorkerRegistration | null> | null = null;

export function validateCustomAudioFile(file: {
  name: string;
  type: string;
  size: number;
}): { ok: true } | { ok: false; error: string } {
  const name = String(file.name || '').trim();
  const type = String(file.type || '').toLowerCase();
  const ext = name.includes('.') ? name.split('.').pop()?.toLowerCase() || '' : '';

  const isAudioMime = type.startsWith('audio/');
  const isAudioExt = ALLOWED_AUDIO_EXTENSIONS.has(ext);
  if (!isAudioMime && !isAudioExt) {
    return {
      ok: false,
      error: 'Format file tidak didukung. Pilih file audio (.mp3, .wav, .ogg, .m4a, .aac).',
    };
  }

  if (!Number.isFinite(file.size) || file.size <= 0) {
    return {
      ok: false,
      error: 'File audio kosong atau tidak dapat dibaca.',
    };
  }

  if (file.size > MAX_CUSTOM_AUDIO_BYTES) {
    return {
      ok: false,
      error: 'Ukuran file nada maksimal 5 MB agar cepat diputar saat pesanan masuk.',
    };
  }

  return { ok: true };
}

export function formatAudioFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function getDeviceNotificationPermission(): DeviceNotificationPermissionState {
  if (typeof window === 'undefined' || typeof Notification === 'undefined') {
    return 'unsupported';
  }
  return Notification.permission;
}

export function isDeviceNotificationEnabled(): boolean {
  if (getDeviceNotificationPermission() !== 'granted') {
    return false;
  }
  try {
    const raw = window.localStorage.getItem(DEVICE_NOTIF_ENABLED_KEY);
    return raw !== '0';
  } catch {
    return true;
  }
}

export function setDeviceNotificationEnabled(enabled: boolean): void {
  try {
    window.localStorage.setItem(DEVICE_NOTIF_ENABLED_KEY, enabled ? '1' : '0');
  } catch {
    // Abaikan jika storage terbatas
  }
}

export async function registerNotificationServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  if (!swRegistrationPromise) {
    swRegistrationPromise = navigator.serviceWorker
      .register('/sw.js')
      .then(async (reg) => {
        try {
          await navigator.serviceWorker.ready;
        } catch {
          // Abaikan
        }
        return reg;
      })
      .catch(() => null);
  }
  return swRegistrationPromise;
}

export async function requestDeviceNotificationPermission(): Promise<{
  permission: DeviceNotificationPermissionState;
  enabled: boolean;
  message: string;
}> {
  const current = getDeviceNotificationPermission();
  if (current === 'unsupported') {
    return {
      permission: 'unsupported',
      enabled: false,
      message: 'Browser atau perangkat ini belum mendukung Notifikasi Device.',
    };
  }

  try {
    const result =
      current === 'granted' ? 'granted' : await Notification.requestPermission();

    if (result === 'granted') {
      setDeviceNotificationEnabled(true);
      await registerNotificationServiceWorker();
      return {
        permission: 'granted',
        enabled: true,
        message: 'Notifikasi device berhasil terhubung! Pesanan baru akan muncul langsung di perangkat Anda.',
      };
    }

    if (result === 'denied') {
      setDeviceNotificationEnabled(false);
      return {
        permission: 'denied',
        enabled: false,
        message: 'Izin notifikasi diblokir browser. Aktifkan izin Notifikasi di pengaturan situs browser lalu coba lagi.',
      };
    }

    return {
      permission: 'default',
      enabled: false,
      message: 'Permintaan izin notifikasi belum disetujui. Klik Izinkan pada popup browser untuk menghubungkan perangkat.',
    };
  } catch {
    return {
      permission: getDeviceNotificationPermission(),
      enabled: false,
      message: 'Tidak dapat meminta izin notifikasi di konteks browser saat ini.',
    };
  }
}

export async function sendDeviceOrderNotification(
  payload: DeviceOrderNotificationPayload,
  options?: { force?: boolean }
): Promise<boolean> {
  if (typeof window === 'undefined') return false;
  const permission = getDeviceNotificationPermission();
  if (permission !== 'granted') return false;
  if (!options?.force && !isDeviceNotificationEnabled()) return false;

  const tag = payload.tag || (payload.orderNumber ? `order-${payload.orderNumber}` : 'kayyisa-order-alert');

  try {
    const reg = await registerNotificationServiceWorker();
    if (reg && typeof reg.showNotification === 'function') {
      await reg.showNotification(payload.title, {
        body: payload.body,
        tag,
        renotify: true,
        requireInteraction: true,
        vibrate: [250, 90, 250, 90, 400],
      } as NotificationOptions);
      return true;
    }
  } catch {
    // Lanjut fallback ke constructor Notification standar
  }

  try {
    const notif = new Notification(payload.title, {
      body: payload.body,
      tag,
      requireInteraction: true,
    });
    notif.onclick = () => {
      try {
        window.focus();
      } catch {
        // Abaikan
      }
      notif.close();
    };
    return true;
  } catch {
    return false;
  }
}

function openAudioDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      reject(new Error('IndexedDB tidak tersedia'));
      return;
    }
    const request = window.indexedDB.open(IDB_NAME, 1);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error('Gagal membuka IndexedDB'));
  });
}

async function writeBlobToIdb(blob: Blob): Promise<void> {
  const db = await openAudioDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).put(blob, IDB_CUSTOM_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menyimpan audio'));
    };
  });
}

async function readBlobFromIdb(): Promise<Blob | null> {
  const db = await openAudioDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readonly');
    const req = tx.objectStore(IDB_STORE).get(IDB_CUSTOM_KEY);
    req.onsuccess = () => {
      db.close();
      resolve(req.result instanceof Blob ? req.result : null);
    };
    req.onerror = () => {
      db.close();
      reject(req.error || new Error('Gagal membaca audio'));
    };
  });
}

async function deleteBlobFromIdb(): Promise<void> {
  const db = await openAudioDatabase();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.objectStore(IDB_STORE).delete(IDB_CUSTOM_KEY);
    tx.oncomplete = () => {
      db.close();
      resolve();
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Gagal menghapus audio'));
    };
  });
}

function fileToDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error || new Error('Gagal membaca file audio'));
    reader.readAsDataURL(file);
  });
}

function setCachedToneUrl(url: string | null, isObjectUrl: boolean): void {
  if (cachedCustomToneUrl && cachedCustomToneIsObjectUrl && cachedCustomToneUrl !== url) {
    try {
      URL.revokeObjectURL(cachedCustomToneUrl);
    } catch {
      // Abaikan
    }
  }
  cachedCustomToneUrl = url;
  cachedCustomToneIsObjectUrl = Boolean(url && isObjectUrl);
}

export function getCustomNotificationToneMeta(): CustomNotificationToneMeta | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(CUSTOM_TONE_META_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CustomNotificationToneMeta>;
    if (!parsed || typeof parsed.fileName !== 'string' || !parsed.fileName) return null;
    return {
      fileName: parsed.fileName,
      mimeType: String(parsed.mimeType || 'audio/mpeg'),
      sizeBytes: Number(parsed.sizeBytes) || 0,
      updatedAt: String(parsed.updatedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

export function getCachedCustomNotificationToneUrl(): string | null {
  if (cachedCustomToneUrl) return cachedCustomToneUrl;
  if (typeof window === 'undefined') return null;
  try {
    const fallbackDataUrl = window.localStorage.getItem(CUSTOM_TONE_FALLBACK_DATA_KEY);
    if (fallbackDataUrl) {
      setCachedToneUrl(fallbackDataUrl, false);
      return fallbackDataUrl;
    }
  } catch {
    // Abaikan
  }
  return null;
}

export async function preloadCustomNotificationToneUrl(): Promise<string | null> {
  if (cachedCustomToneUrl) return cachedCustomToneUrl;
  try {
    const blob = await readBlobFromIdb();
    if (blob) {
      const objUrl = URL.createObjectURL(blob);
      setCachedToneUrl(objUrl, true);
      return objUrl;
    }
  } catch {
    // Fallback ke localStorage data URL di bawah
  }
  return getCachedCustomNotificationToneUrl();
}

export async function saveCustomNotificationTone(
  file: File
): Promise<{ ok: true; meta: CustomNotificationToneMeta } | { ok: false; error: string }> {
  const check = validateCustomAudioFile(file);
  if (!check.ok) {
    return check;
  }

  const meta: CustomNotificationToneMeta = {
    fileName: file.name,
    mimeType: file.type || 'audio/mpeg',
    sizeBytes: file.size,
    updatedAt: new Date().toISOString(),
  };

  let savedToIdb = false;
  try {
    await writeBlobToIdb(file);
    savedToIdb = true;
    const objUrl = URL.createObjectURL(file);
    setCachedToneUrl(objUrl, true);
    try {
      window.localStorage.removeItem(CUSTOM_TONE_FALLBACK_DATA_KEY);
    } catch {
      // Abaikan
    }
  } catch {
    savedToIdb = false;
  }

  if (!savedToIdb) {
    try {
      const dataUrl = await fileToDataUrl(file);
      window.localStorage.setItem(CUSTOM_TONE_FALLBACK_DATA_KEY, dataUrl);
      setCachedToneUrl(dataUrl, false);
    } catch {
      return {
        ok: false,
        error: 'Penyimpanan browser penuh. Pilih file audio yang lebih kecil (di bawah 1.5 MB).',
      };
    }
  }

  try {
    window.localStorage.setItem(CUSTOM_TONE_META_KEY, JSON.stringify(meta));
  } catch {
    // Abaikan jika metadata gagal disimpan
  }

  return { ok: true, meta };
}

export async function clearCustomNotificationTone(): Promise<void> {
  setCachedToneUrl(null, false);
  try {
    window.localStorage.removeItem(CUSTOM_TONE_META_KEY);
    window.localStorage.removeItem(CUSTOM_TONE_FALLBACK_DATA_KEY);
  } catch {
    // Abaikan
  }
  try {
    await deleteBlobFromIdb();
  } catch {
    // Abaikan
  }
}
