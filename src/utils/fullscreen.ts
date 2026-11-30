const FIRST_ACCESS_FULLSCREEN_KEY = 'kayyisa_first_fullscreen_attempted_v1';

interface FullscreenDebugSnapshot {
  isFullscreen: boolean;
  autoTriedCount: number;
  lastAutoResult: boolean | null;
  toggleCount: number;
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
      autoTriedCount: 0,
      lastAutoResult: null,
      toggleCount: 0,
    };
  }
  if (!window.__kayyisaFullscreenState) {
    window.__kayyisaFullscreenState = {
      isFullscreen: isCurrentlyFullscreen(),
      autoTriedCount: 0,
      lastAutoResult: null,
      toggleCount: 0,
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

export async function enterFullscreenSafe(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (isCurrentlyFullscreen()) {
    updateFullscreenDebugState({ isFullscreen: true });
    return true;
  }

  const root = document.documentElement as WebkitElement | null;
  if (!root) return false;

  try {
    if (typeof root.requestFullscreen === 'function') {
      try {
        await root.requestFullscreen({ navigationUI: 'hide' });
      } catch {
        await root.requestFullscreen();
      }
      const active = isCurrentlyFullscreen();
      updateFullscreenDebugState({ isFullscreen: active });
      return active;
    }

    if (typeof root.webkitRequestFullscreen === 'function') {
      await Promise.resolve(root.webkitRequestFullscreen());
      const active = isCurrentlyFullscreen();
      updateFullscreenDebugState({ isFullscreen: active });
      return active;
    }

    return false;
  } catch {
    const active = isCurrentlyFullscreen();
    updateFullscreenDebugState({ isFullscreen: active });
    return false;
  }
}

export async function exitFullscreenSafe(): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  if (!isCurrentlyFullscreen()) {
    updateFullscreenDebugState({ isFullscreen: false });
    return true;
  }

  const doc = document as WebkitDocument;
  try {
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await Promise.resolve(doc.webkitExitFullscreen());
    }
    const active = isCurrentlyFullscreen();
    updateFullscreenDebugState({ isFullscreen: active });
    return !active;
  } catch {
    const active = isCurrentlyFullscreen();
    updateFullscreenDebugState({ isFullscreen: active });
    return false;
  }
}

export async function toggleFullscreenSafe(): Promise<boolean> {
  const prev = getDebugSnapshot();
  updateFullscreenDebugState({ toggleCount: prev.toggleCount + 1 });

  if (isCurrentlyFullscreen()) {
    await exitFullscreenSafe();
    return false;
  }
  await enterFullscreenSafe();
  return isCurrentlyFullscreen();
}
