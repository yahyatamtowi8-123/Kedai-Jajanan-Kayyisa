export interface ExtensionErrorSignal {
  filename?: string;
  message?: string;
  stack?: string;
}

const EXTENSION_SCHEME_RE = /^(?:chrome-extension|moz-extension|safari-extension):\/\//i;
const APP_SOURCE_RE = /(?:localhost|127\.0\.0\.1|\/src\/|\/assets\/|\.tsx?(?::|\b))/i;

export function isExternalExtensionError(signal: ExtensionErrorSignal): boolean {
  const filename = String(signal.filename || '').trim();
  const stack = String(signal.stack || '');

  if (EXTENSION_SCHEME_RE.test(filename)) {
    return !APP_SOURCE_RE.test(stack);
  }

  if (
    /(?:chrome-extension|moz-extension|safari-extension):\/\//i.test(stack) &&
    !APP_SOURCE_RE.test(stack)
  ) {
    return true;
  }

  return false;
}

export function ensureWritableFetchOnTarget(target: object | null | undefined): boolean {
  if (!target || (typeof target !== 'object' && typeof target !== 'function')) {
    return false;
  }

  let desc: PropertyDescriptor | undefined;
  try {
    desc = Object.getOwnPropertyDescriptor(target, 'fetch');
  } catch {
    return false;
  }

  if (!desc || typeof desc.get !== 'function' || desc.set || !desc.configurable) {
    return false;
  }

  const originalGetter = desc.get;
  let customFetch: unknown = undefined;

  try {
    Object.defineProperty(target, 'fetch', {
      configurable: true,
      enumerable: desc.enumerable ?? true,
      get(this: unknown) {
        if (typeof customFetch === 'function') {
          return customFetch;
        }
        return originalGetter.call(this);
      },
      set(val: unknown) {
        if (typeof val === 'function') {
          customFetch = val;
        }
      },
    });
    return true;
  } catch {
    return false;
  }
}

let isGuardInstalled = false;

export function installExtensionFetchGuard(): void {
  if (typeof window === 'undefined' || isGuardInstalled) return;
  isGuardInstalled = true;

  ensureWritableFetchOnTarget(window);
  try {
    ensureWritableFetchOnTarget(Object.getPrototypeOf(window));
  } catch {
    // Abaikan jika prototype tidak dapat diakses
  }

  window.addEventListener(
    'error',
    (event: ErrorEvent) => {
      const stack =
        event.error && typeof event.error === 'object' && 'stack' in event.error
          ? String((event.error as { stack?: unknown }).stack || '')
          : '';
      if (
        isExternalExtensionError({
          filename: event.filename,
          message: event.message,
          stack,
        })
      ) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    },
    true
  );
}
