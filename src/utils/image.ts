import type { StoreAnnouncement, StoreSettings } from '../types';

export const MAX_ANNOUNCEMENT_POSTER_LENGTH = 150000;
export const MAX_TOTAL_SETTINGS_BYTES_SAFE = 900000;
export const MAX_ANNOUNCEMENT_FILE_SIZE_BYTES = 10 * 1024 * 1024; // 10 MB raw upload before compression

const SAFE_IMAGE_DATA_URL_RE = /^data:image\/(?:png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i;
const SAFE_HTTP_URL_RE = /^https?:\/\//i;

export function isValidAnnouncementImageUrl(url: string | undefined | null): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (clean.length > MAX_ANNOUNCEMENT_POSTER_LENGTH) return false;
  return SAFE_IMAGE_DATA_URL_RE.test(clean) || SAFE_HTTP_URL_RE.test(clean);
}

export function isSupportedPosterImageFile(file: { type?: string; size?: number }): {
  ok: boolean;
  error?: string;
} {
  const mime = String(file.type || '').toLowerCase();
  if (!mime.startsWith('image/')) {
    return {
      ok: false,
      error: 'Format file tidak didukung. Pilih file gambar JPG, PNG, WebP, atau GIF.',
    };
  }
  const size = Number(file.size) || 0;
  if (size <= 0) {
    return {
      ok: false,
      error: 'File gambar kosong atau tidak dapat dibaca.',
    };
  }
  if (size > MAX_ANNOUNCEMENT_FILE_SIZE_BYTES) {
    return {
      ok: false,
      error: 'Ukuran file gambar terlalu besar (maksimal 10 MB).',
    };
  }
  return { ok: true };
}

export const MAX_QRIS_IMAGE_LENGTH = 150000;
export const MAX_PAYMENT_PROOF_LENGTH = 150000;

export function isValidQrisImageUrl(url: string | undefined | null): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (clean.length > MAX_QRIS_IMAGE_LENGTH) return false;
  return SAFE_IMAGE_DATA_URL_RE.test(clean) || SAFE_HTTP_URL_RE.test(clean);
}

export function isValidPaymentProofUrl(url: string | undefined | null): boolean {
  const clean = String(url || '').trim();
  if (!clean) return false;
  if (clean.length > MAX_PAYMENT_PROOF_LENGTH) return false;
  return SAFE_IMAGE_DATA_URL_RE.test(clean) || SAFE_HTTP_URL_RE.test(clean);
}

export function computeRemainingAnnouncementPosterBudget(
  settings: Pick<
    StoreSettings,
    'customLogoUrl' | 'qrisImageUrl' | 'customNotificationTone' | 'announcements'
  >,
  editingAnnouncementId?: string | null
): number {
  const logoLen = String(settings.customLogoUrl || '').length;
  const qrisLen = String(settings.qrisImageUrl || '').length;
  const toneLen = String(settings.customNotificationTone?.dataUrl || '').length;
  const otherAnnouncementsLen = (Array.isArray(settings.announcements)
    ? settings.announcements
    : []
  )
    .filter((ann) => ann.id !== editingAnnouncementId)
    .reduce((sum, ann) => sum + JSON.stringify(ann).length, 0);

  const baseOverhead = 25000;
  const remaining =
    MAX_TOTAL_SETTINGS_BYTES_SAFE -
    logoLen -
    qrisLen -
    toneLen -
    otherAnnouncementsLen -
    baseOverhead;

  return Math.max(0, Math.min(MAX_ANNOUNCEMENT_POSTER_LENGTH, remaining));
}

export function getAnnouncementPosterTargetMaxLength(
  settings: Pick<
    StoreSettings,
    'customLogoUrl' | 'qrisImageUrl' | 'customNotificationTone' | 'announcements'
  >,
  editingAnnouncementId?: string | null
): number {
  return computeRemainingAnnouncementPosterBudget(settings, editingAnnouncementId);
}

/**
 * Resize and compress a user-uploaded image File to a lightweight JPEG data URL
 * so it fits comfortably within Firestore document size limits (< 150KB).
 */
export function compressImageFileToDataUrl(
  file: File,
  maxDimension = 320,
  quality = 0.85
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Format gambar tidak valid.'));
        return;
      }
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onerror = () => resolve(rawDataUrl);
      img.onload = () => {
        const maxSide = Math.max(img.width || 1, img.height || 1);
        const scale = Math.min(1, maxDimension / maxSide);
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(rawDataUrl);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

/**
 * Progressively compress an announcement poster so it stays visually sharp
 * while strictly fitting within the given Firestore data-URL character budget.
 */
export function compressPosterImageFileToDataUrl(
  file: File,
  targetMaxLength: number = MAX_ANNOUNCEMENT_POSTER_LENGTH
): Promise<string> {
  return new Promise((resolve, reject) => {
    const check = isSupportedPosterImageFile(file);
    if (!check.ok) {
      reject(new Error(check.error || 'Format gambar tidak valid.'));
      return;
    }

    const safeBudget = Math.min(MAX_ANNOUNCEMENT_POSTER_LENGTH, targetMaxLength);
    if (safeBudget < 12000) {
      reject(
        new Error(
          'Kapasitas penyimpanan poster pengumuman sudah penuh. Hapus poster pada pengumuman lama terlebih dahulu.'
        )
      );
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      if (typeof reader.result !== 'string') {
        reject(new Error('Format gambar tidak valid.'));
        return;
      }
      const rawDataUrl = reader.result;
      const img = new Image();
      img.onerror = () => reject(new Error('Gambar tidak dapat diproses. Coba file JPG atau PNG lain.'));
      img.onload = () => {
        const attempts: Array<{ maxDim: number; quality: number }> = [
          { maxDim: 960, quality: 0.84 },
          { maxDim: 820, quality: 0.76 },
          { maxDim: 720, quality: 0.68 },
          { maxDim: 640, quality: 0.58 },
          { maxDim: 540, quality: 0.5 },
          { maxDim: 460, quality: 0.42 },
          { maxDim: 380, quality: 0.36 },
        ];

        let best = '';
        for (const attempt of attempts) {
          const maxSide = Math.max(img.width || 1, img.height || 1);
          const scale = Math.min(1, attempt.maxDim / maxSide);
          const targetW = Math.max(1, Math.round(img.width * scale));
          const targetH = Math.max(1, Math.round(img.height * scale));
          const canvas = document.createElement('canvas');
          canvas.width = targetW;
          canvas.height = targetH;
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            reject(new Error('Browser tidak mendukung pemrosesan gambar.'));
            return;
          }
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, targetW, targetH);
          ctx.drawImage(img, 0, 0, targetW, targetH);
          const candidate = canvas.toDataURL('image/jpeg', attempt.quality);
          best = candidate;
          if (candidate.length <= safeBudget) {
            resolve(candidate);
            return;
          }
        }

        if (best && best.length <= safeBudget) {
          resolve(best);
        } else {
          reject(
            new Error(
              'Ukuran gambar setelah kompresi masih melebihi sisa kapasitas pengumuman. Coba gunakan gambar lebih sederhana atau hapus poster lama.'
            )
          );
        }
      };
      img.src = rawDataUrl;
    };
    reader.readAsDataURL(file);
  });
}

export function sanitizeAnnouncementsForSync(
  announcements: StoreAnnouncement[] | undefined
): StoreAnnouncement[] {
  if (!Array.isArray(announcements)) return [];
  return announcements.slice(0, 20).map((ann) => {
    const cleanImg = String(ann.imageUrl || '').trim();
    if (cleanImg && isValidAnnouncementImageUrl(cleanImg)) {
      return { ...ann, imageUrl: cleanImg };
    }
    const rest = { ...ann };
    delete rest.imageUrl;
    return rest;
  });
}

export function dataUrlToBlob(dataUrl: string): Blob | null {
  try {
    const [meta, base64] = dataUrl.split(',');
    if (!meta || !base64) return null;
    const mimeMatch = /^data:([^;]+);base64$/i.exec(meta);
    const mime = mimeMatch?.[1] || 'image/jpeg';
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) {
      bytes[i] = binary.charCodeAt(i);
    }
    return new Blob([bytes], { type: mime });
  } catch {
    return null;
  }
}

export async function downloadDataOrRemoteImage(
  imageUrl: string,
  filename = 'QRIS-Kedai-Jajanan-Kayyisa.jpg'
): Promise<boolean> {
  const clean = String(imageUrl || '').trim();
  if (!clean) return false;

  try {
    let href = clean;
    let objectUrl: string | null = null;

    if (clean.startsWith('data:image/')) {
      const blob = dataUrlToBlob(clean);
      if (blob) {
        objectUrl = URL.createObjectURL(blob);
        href = objectUrl;
      }
    } else if (/^https?:\/\//i.test(clean)) {
      try {
        const res = await fetch(clean);
        if (res.ok) {
          const blob = await res.blob();
          objectUrl = URL.createObjectURL(blob);
          href = objectUrl;
        }
      } catch {
        // fallback ke tautan langsung bila CORS dibatasi
      }
    } else {
      return false;
    }

    const link = document.createElement('a');
    link.href = href;
    link.download = filename;
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    link.remove();

    if (objectUrl) {
      window.setTimeout(() => URL.revokeObjectURL(objectUrl!), 1500);
    }
    return true;
  } catch {
    return false;
  }
}
