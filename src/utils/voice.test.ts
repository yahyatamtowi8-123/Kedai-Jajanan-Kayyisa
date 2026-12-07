import test from 'node:test';
import assert from 'node:assert/strict';
import {
  getCustomerOrderToneSteps,
  isIndonesianVoiceDescriptor,
  pickVoiceDescriptorMatch,
} from './voice';

test('isIndonesianVoiceDescriptor accepts Indonesian codes (id-ID, in-ID, ind) and rejects English voices', () => {
  assert.equal(
    isIndonesianVoiceDescriptor({ name: 'English United States Female', lang: 'en-US' }),
    false
  );
  assert.equal(
    isIndonesianVoiceDescriptor({ name: 'English Female', lang: '' }),
    false
  );
  assert.equal(
    isIndonesianVoiceDescriptor({ name: 'Bahasa Indonesia Female', lang: 'id-ID' }),
    true
  );
  assert.equal(
    isIndonesianVoiceDescriptor({ name: 'Android TTS', lang: 'in_ID' }),
    true
  );
  assert.equal(
    isIndonesianVoiceDescriptor({ name: 'Huawei TTS Female', lang: 'ind-IDN' }),
    true
  );
});

test('pickVoiceDescriptorMatch never falls back to English voices on Huawei MatePad-style lists', () => {
  const onlyEnglishVoices = [
    { name: 'Google US English Female', lang: 'en-US' },
    { name: 'English United Kingdom', lang: 'en-GB' },
  ];
  assert.equal(pickVoiceDescriptorMatch(onlyEnglishVoices, 'adult_female'), -1);

  const mixedMatePadVoices = [
    { name: 'English United States', lang: 'en-US' },
    { name: 'Ardhika Male', lang: 'id-ID' },
    { name: 'Google Bahasa Indonesia Female', lang: 'in-ID' },
  ];
  assert.equal(pickVoiceDescriptorMatch(mixedMatePadVoices, 'adult_female'), 2);
});

test('getCustomerOrderToneSteps provides distinct chime melodies for confirmed vs completed orders', () => {
  const confirmed = getCustomerOrderToneSteps('confirmed');
  const completed = getCustomerOrderToneSteps('completed');

  assert.ok(confirmed.length >= 3);
  assert.ok(completed.length > confirmed.length);
  const confirmedEnd = Math.max(...confirmed.map((s) => s.offset + s.duration));
  const completedEnd = Math.max(...completed.map((s) => s.offset + s.duration));
  assert.ok(completedEnd > confirmedEnd);
});
