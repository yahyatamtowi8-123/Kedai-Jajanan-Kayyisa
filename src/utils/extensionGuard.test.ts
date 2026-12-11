import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ensureWritableFetchOnTarget,
  isExternalExtensionError,
} from './extensionGuard';

test('isExternalExtensionError detects chrome-extension errors without app frames', () => {
  assert.equal(
    isExternalExtensionError({
      filename: 'chrome-extension://fjnbnpbmkenffdnngjfgmeleoegfcffe/static/js/contentInt.js',
      message: 'TypeError: Cannot set property fetch of #<Window> which has only a getter',
      stack:
        'TypeError: Cannot set property fetch of #<Window> which has only a getter\n    at chrome-extension://fjnbnpbmkenffdnngjfgmeleoegfcffe/static/js/contentInt.js:1:5895',
    }),
    true
  );
});

test('isExternalExtensionError never suppresses errors that include app source frames', () => {
  assert.equal(
    isExternalExtensionError({
      filename: 'http://localhost:3000/src/App.tsx',
      message: 'Cannot read properties of undefined',
      stack: 'Error\n    at App (http://localhost:3000/src/App.tsx:10:5)',
    }),
    false
  );

  assert.equal(
    isExternalExtensionError({
      filename: 'chrome-extension://abc/content.js',
      message: 'Mixed stack error',
      stack: 'Error\n    at handleClick (http://localhost:3000/src/App.tsx:42:9)',
    }),
    false
  );
});

test('ensureWritableFetchOnTarget makes configurable getter-only fetch safely assignable', () => {
  const originalFetch = () => 'native-fetch';
  const target: Record<string, unknown> = {};
  Object.defineProperty(target, 'fetch', {
    configurable: true,
    enumerable: true,
    get() {
      return originalFetch;
    },
  });

  const patched = ensureWritableFetchOnTarget(target);
  assert.equal(patched, true);
  assert.equal(target.fetch, originalFetch);

  const wrappedFetch = () => 'wrapped-fetch';
  target.fetch = wrappedFetch;
  assert.equal(target.fetch, wrappedFetch);
});

test('ensureWritableFetchOnTarget skips safely when fetch is non-configurable', () => {
  const originalFetch = () => 'locked-fetch';
  const target: Record<string, unknown> = {};
  Object.defineProperty(target, 'fetch', {
    configurable: false,
    enumerable: true,
    get() {
      return originalFetch;
    },
  });

  const patched = ensureWritableFetchOnTarget(target);
  assert.equal(patched, false);
  assert.equal(target.fetch, originalFetch);
});
