const FIRST_ACCESS_FULLSCREEN_KEY = 'kayyisa_first_fullscreen_attempted_v1';

interface FullscreenDebugSnapshot {
  isFullscreen: boolean;
  mandatoryLocked: boolean;
  autoTriedCount: number;
  lastAutoResult: boolean | null;
  toggleCount: number;
  reenterCount: number;
}

declare global {
  interface Window {
    __kayyisaFullscreenState?: FullscreenDebugSnapshot;
  }
}

interface WebkitDocument extends Document {
  webkitFullscreenEnabled?: boolean;
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface WebkitElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

let inMemoryFirstAttempt = false;

function getDebugSnapshot(): FullscreenDebugSnapshot {
  if (typeof window === 'undefined') {
    return {
      isFullscreen: false,
      mandatoryLocked: false,
      autoTriedCount: 0,
      lastAutoResult: null,
      toggleCount: 0,
      reenterCount: 0,
    };
  }
  if (!window.__kayyisaFullscreenState) {
    window.__kayyisaFullscreenState = {
      isFullscreen: isCurrentlyFullscreen(),
      mandatoryLocked: false,
      autoTriedCount: 0,
      lastAutoResult: null,
      toggleCount: 0,
      reenterCount: 0,
    };
  }
  return window.__kayyisaFullscreenState;
}

export function updateFullscreenDebugState(
  partial: Partial<FullscreenDebugSnapshot>
): void {
  if (typeof window === 'undefined') return;
  const current = getDebugSnapshot();
  window.__kayyisaFullscreenState = {
    ...current,
    ...partial,
  };
}

export function shouldAttemptAutoFullscreen(params: {
  hasTriedInitial: boolean;
  hasUserExited: boolean;
  isAlreadyFullscreen: boolean;
}): boolean {
  if (params.hasTriedInitial || params.hasUserExited || params.isAlreadyFullscreen) {
    return false;
  }
  return true;
}

/**
 * Menentukan apakah layar pengunci Wajib Fullscreen harus ditampilkan.
 * Mengembalikan `true` ketika browser mendukung fullscreen, tidak diblokir
 * Permissions Policy (mis. iframe tanpa allowfullscreen), belum berada di mode
 * fullscreen, dan animasi pembuka sudah selesai.
 */
export function resolveMandatoryFullscreenGate(params: {
  supported: boolean;
  policyBlocked: boolean;
  isFullscreen: boolean;
  isOpeningView: boolean;
}): boolean {
  if (!params.supported || params.policyBlocked || params.isFullscreen || params.isOpeningView) {
    return false;
  }
  return true;
}

export function canExitFullscreenInUi(): boolean {
  return false;
}

export function hasAttemptedFirstAccessFullscreen(): boolean {
  if (inMemoryFirstAttempt) return true;
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(FIRST_ACCESS_FULLSCREEN_KEY) === '1';
  } catch {
    return inMemoryFirstAttempt;
  }
}

export function markFirstAccessFullscreenAttempted(): void {
  inMemoryFirstAttempt = true;
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(FIRST_ACCESS_FULLSCREEN_KEY, '1');
  } catch {
    // Abaikan jika sessionStorage dibatasi
  }
}

export function isFullscreenSupported(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  const root = document.documentElement as WebkitElement | null;
  // Jika fullscreenEnabled secara eksplisit false, browser/iframe menonaktifkan Fullscreen API
  if (doc.fullscreenEnabled === false && doc.webkitFullscreenEnabled !== true) {
    return false;
  }
  return Boolean(
    doc.fullscreenEnabled ||
      doc.webkitFullscreenEnabled ||
      typeof root?.requestFullscreen === 'function' ||
      typeof root?.webkitRequestFullscreen === 'function'
  );
}

export function isCurrentlyFullscreen(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as WebkitDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

export interface EnterFullscreenResult {
  entered: boolean;
  policyBlocked: boolean;
}

export async function enterFullscreenWithStatus(): Promise<EnterFullscreenResult> {
  if (typeof document === 'undefined') {
    return { entered: false, policyBlocked: true };
  }
  if (isCurrentlyFullscreen()) {
    updateFullscreenDebugState({ isFullscreen: true, mandatoryLocked: false });
    return { entered: true, policyBlocked: false };
  }
  if (!isFullscreenSupported()) {
    return { entered: false, policyBlocked: true };
  }

  const root = document.documentElement as WebkitElement | null;
  if (!root) {
    return { entered: false, policyBlocked: true };
  }

  try {
    if (typeof root.requestFullscreen === 'function') {
      try {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } catch (optErr) {
        const optMsg = optErr instanceof Error ? optErr.message.toLowerCase() : '';
        if (optMsg.includes('gesture') || optMsg.includes('permissions')) {
          throw optErr;
        }
        await root.requestFullscreen();
      }
      const active = isCurrentlyFullscreen();
      updateFullscreenDebugState({ isFullscreen: active, mandatoryLocked: !active });
      return { entered: active, policyBlocked: false };
    }

    if (typeof root.webkitRequestFullscreen === 'function') {
      await Promise.resolve(root.webkitRequestFullscreen());
      const active = isCurrentlyFullscreen();
      updateFullscreenDebugState({ isFullscreen: active, mandatoryLocked: !active });
      return { entered: active, policyBlocked: false };
    }

    return { entered: false, policyBlocked: true };
  } catch (err) {
    const active = isCurrentlyFullscreen();
    updateFullscreenDebugState({ isFullscreen: active });
    const msg = err instanceof Error ? err.message.toLowerCase() : '';
    const isPolicyError =
      !isFullscreenSupported() ||
      msg.includes('permissions policy') ||
      msg.includes('disallowed');
    return { entered: active, policyBlocked: isPolicyError };
  }
}

export async function enterFullscreenSafe(): Promise<boolean> {
  const result = await enterFullscreenWithStatus();
  return result.entered;
}

/**
 * Mode layar penuh bersifat wajib: aksi dari UI selalu memastikan masuk layar penuh
 * dan tidak pernah menyediakan jalur keluar layar penuh dari aplikasi.
 */
export async function enforceFullscreenSafe(): Promise<boolean> {
  const prev = getDebugSnapshot();
  updateFullscreenDebugState({ toggleCount: prev.toggleCount + 1 });
  await enterFullscreenSafe();
  return isCurrentlyFullscreen();
}
