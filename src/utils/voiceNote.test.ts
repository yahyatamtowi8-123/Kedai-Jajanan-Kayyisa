import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_VOICE_NOTE_DATA_URL_LENGTH,
  MAX_VOICE_NOTE_DURATION_SEC,
  buildVoiceNoteSummaryText,
  formatVoiceNoteDuration,
  getSupportedVoiceNoteMimeType,
  isValidVoiceNoteDataUrl,
  normalizeVoiceNoteDuration,
} from './voiceNote';

test('formatVoiceNoteDuration and buildVoiceNoteSummaryText format seconds consistently', () => {
  assert.equal(formatVoiceNoteDuration(0), '0:00');
  assert.equal(formatVoiceNoteDuration(8), '0:08');
  assert.equal(formatVoiceNoteDuration(65), '1:05');
  assert.equal(buildVoiceNoteSummaryText(14), 'Pesan suara (0:14)');
});

test('normalizeVoiceNoteDuration clamps values to valid 1..MAX bounds', () => {
  assert.equal(normalizeVoiceNoteDuration(0), 1);
  assert.equal(normalizeVoiceNoteDuration(-5), 1);
  assert.equal(normalizeVoiceNoteDuration(12.4), 12);
  assert.equal(
    normalizeVoiceNoteDuration(999),
    MAX_VOICE_NOTE_DURATION_SEC
  );
});

test('isValidVoiceNoteDataUrl validates audio prefix, base64 marker, and max byte budget', () => {
  assert.equal(isValidVoiceNoteDataUrl('data:audio/webm;base64,AAAAABBBBBCCCCCDDDDDEEEEE'), true);
  assert.equal(isValidVoiceNoteDataUrl('data:text/plain;base64,AAAAABBBBBCCCCCDDDDDEEEEE'), false);
  assert.equal(isValidVoiceNoteDataUrl('data:audio/webm;base64,short'), false);
  assert.equal(
    isValidVoiceNoteDataUrl(
      `data:audio/webm;base64,${'A'.repeat(MAX_VOICE_NOTE_DATA_URL_LENGTH)}`
    ),
    false
  );
});

test('getSupportedVoiceNoteMimeType selects best supported audio codec or safe fallback', () => {
  assert.equal(
    getSupportedVoiceNoteMimeType((mime) => mime === 'audio/mp4'),
    'audio/mp4'
  );
  assert.equal(
    getSupportedVoiceNoteMimeType((mime) => mime === 'audio/webm;codecs=opus'),
    'audio/webm;codecs=opus'
  );
  assert.equal(
    getSupportedVoiceNoteMimeType(() => false),
    'audio/webm'
  );
});
