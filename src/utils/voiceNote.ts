export const MAX_VOICE_NOTE_DURATION_SEC = 60;
export const MAX_VOICE_NOTE_DATA_URL_LENGTH = 450000;

export interface VoiceNoteDraft {
  dataUrl: string;
  mimeType: string;
  durationSec: number;
}

export function formatVoiceNoteDuration(rawSeconds: number): string {
  const safe = Math.max(0, Math.min(3599, Math.round(Number(rawSeconds) || 0)));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}

export function buildVoiceNoteSummaryText(durationSec: number): string {
  return `Pesan suara (${formatVoiceNoteDuration(durationSec)})`;
}

export function isValidVoiceNoteDataUrl(dataUrl: string): boolean {
  const trimmed = String(dataUrl || '').trim();
  if (!trimmed.startsWith('data:audio/')) return false;
  if (trimmed.length > MAX_VOICE_NOTE_DATA_URL_LENGTH) return false;
  return trimmed.includes(';base64,') && trimmed.length > 32;
}

export function normalizeVoiceNoteDuration(durationSec: number): number {
  return Math.max(
    1,
    Math.min(MAX_VOICE_NOTE_DURATION_SEC, Math.round(Number(durationSec) || 1))
  );
}

export function getSupportedVoiceNoteMimeType(
  isTypeSupported?: (mime: string) => boolean
): string {
  const checker =
    isTypeSupported ||
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (mime: string) => MediaRecorder.isTypeSupported(mime)
      : null);

  if (!checker) return 'audio/webm';

  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const mime of candidates) {
    try {
      if (checker(mime)) return mime;
    } catch {
      // Lanjut cek kandidat berikutnya
    }
  }
  return 'audio/webm';
}

export function blobToAudioDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result) {
        reject(new Error('Hasil rekaman suara kosong.'));
        return;
      }
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Gagal memproses file rekaman suara.'));
    reader.readAsDataURL(blob);
  });
}
