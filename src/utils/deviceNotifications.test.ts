import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_NOTIFICATION_TONE_URL,
  formatAudioFileSize,
  isValidCloudToneDataUrl,
  MAX_CLOUD_AUDIO_DATA_URL_LENGTH,
  MAX_CUSTOM_AUDIO_BYTES,
  normalizeOrderNotificationSettings,
  validateCustomAudioFile,
} from './deviceNotifications';
import { getDefaultGojekToneSteps } from './voice';

test('validateCustomAudioFile accepts valid audio files and rejects invalid types or oversized files', () => {
  assert.deepEqual(
    validateCustomAudioFile({ name: 'gojek-ring.mp3', type: 'audio/mpeg', size: 120_000 }),
    { ok: true }
  );
  assert.deepEqual(
    validateCustomAudioFile({ name: 'kasir-alert.m4a', type: '', size: 480_000 }),
    { ok: true }
  );

  const badExt = validateCustomAudioFile({
    name: 'foto.png',
    type: 'image/png',
    size: 50_000,
  });
  assert.equal(badExt.ok, false);

  const empty = validateCustomAudioFile({
    name: 'empty.wav',
    type: 'audio/wav',
    size: 0,
  });
  assert.equal(empty.ok, false);

  const tooBig = validateCustomAudioFile({
    name: 'long.mp3',
    type: 'audio/mpeg',
    size: MAX_CUSTOM_AUDIO_BYTES + 1,
  });
  assert.equal(tooBig.ok, false);
});

test('formatAudioFileSize formats KB and MB cleanly', () => {
  assert.equal(formatAudioFileSize(0), '0 KB');
  assert.equal(formatAudioFileSize(512), '1 KB');
  assert.equal(formatAudioFileSize(256 * 1024), '256 KB');
  assert.equal(formatAudioFileSize(1.5 * 1024 * 1024), '1.5 MB');
});

test('getDefaultGojekToneSteps defines a loud, energetic, multi-layer Gojek-style sequence', () => {
  const steps = getDefaultGojekToneSteps();
  assert.ok(steps.length >= 12, 'Expected energetic multi-burst alert sequence');

  const maxGain = Math.max(...steps.map((s) => s.gain));
  assert.ok(maxGain >= 0.55, 'Expected loud peak gain for high-energy alert');

  const waveTypes = new Set(steps.map((s) => s.wave));
  assert.ok(waveTypes.has('square') && waveTypes.has('triangle') && waveTypes.has('sine'));

  const maxOffset = Math.max(...steps.map((s) => s.offset + s.duration));
  assert.ok(maxOffset >= 1.2, 'Expected sustained two-phrase Gojek-style ring duration');
});

test('isValidCloudToneDataUrl enforces base64 audio data URI and Firestore doc limit', () => {
  assert.equal(isValidCloudToneDataUrl('data:audio/wav;base64,UklGRg=='), true);
  assert.equal(isValidCloudToneDataUrl(''), false);
  assert.equal(isValidCloudToneDataUrl('data:image/png;base64,AAA='), false);
  const oversized = `data:audio/mpeg;base64,${'A'.repeat(MAX_CLOUD_AUDIO_DATA_URL_LENGTH)}`;
  assert.equal(isValidCloudToneDataUrl(oversized), false);
});

test('normalizeOrderNotificationSettings enforces defaults, clamps volume, and points to uploaded MP3', () => {
  assert.equal(
    DEFAULT_NOTIFICATION_TONE_URL,
    '/assets/aistudio/Pesan_Masuk_Kayyisa_5e19b248.mp3'
  );
  const def = normalizeOrderNotificationSettings(null);
  assert.deepEqual(def, {
    orderToneEnabled: true,
    customerOrderToneEnabled: true,
    chatToneEnabled: true,
    toneVolume: 1,
    defaultToneMode: 'default_mp3',
  });

  const clamped = normalizeOrderNotificationSettings({
    orderToneEnabled: false,
    toneVolume: 0.05,
    defaultToneMode: 'gojek_synth',
  });
  assert.equal(clamped.orderToneEnabled, false);
  assert.equal(clamped.customerOrderToneEnabled, true);
  assert.equal(clamped.toneVolume, 0.25);
  assert.equal(clamped.defaultToneMode, 'gojek_synth');
});


