import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ORDER_PROCESSING_VOICE_TEXT,
  ORDER_READY_FOR_PICKUP_VOICE_TEXT,
  VOICE_AUDIO_URLS,
  getCustomerOrderToneSteps,
  getCustomerStageNotificationText,
  getVoiceAudioUrl,
  getVoiceConfig,
  isIndonesianVoiceDescriptor,
  pickVoiceDescriptorMatch,
  resolveNotificationTonePlan,
} from './voice';
import { DEFAULT_NOTIFICATION_TONE_URL } from './deviceNotifications';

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

test('resolveNotificationTonePlan uses Pesan Masuk Kayyisa MP3 as default app notification tone', () => {
  const defaultPlan = resolveNotificationTonePlan({
    hasCustomMeta: false,
    cachedCustomUrl: null,
    notificationSettings: null,
  });
  assert.equal(defaultPlan.source, 'default_mp3');
  assert.equal(defaultPlan.audioUrl, DEFAULT_NOTIFICATION_TONE_URL);
  assert.equal(defaultPlan.volume, 1);

  const customPlan = resolveNotificationTonePlan({
    hasCustomMeta: true,
    cachedCustomUrl: 'blob:custom-tone',
    notificationSettings: { defaultToneMode: 'default_mp3', toneVolume: 0.75 },
  });
  assert.equal(customPlan.source, 'custom');
  assert.equal(customPlan.audioUrl, 'blob:custom-tone');
  assert.equal(customPlan.volume, 0.75);

  const synthPlan = resolveNotificationTonePlan({
    hasCustomMeta: false,
    cachedCustomUrl: null,
    notificationSettings: { defaultToneMode: 'gojek_synth', toneVolume: 0.8 },
  });
  assert.equal(synthPlan.source, 'default_gojek');
  assert.equal(synthPlan.audioUrl, undefined);
  assert.equal(synthPlan.volume, 0.8);
});

test('order_processing voice config and confirmed stage return the exact requested Indonesian message', () => {
  const cfg = getVoiceConfig('order_processing');
  assert.equal(cfg.kind, 'order_processing');
  assert.equal(cfg.voiceProfile, 'adult_female');
  assert.equal(cfg.text, 'Pesananmu sedang diproses, mohon menunggu ya');
  assert.equal(cfg.text, ORDER_PROCESSING_VOICE_TEXT);
  assert.equal(
    getCustomerStageNotificationText('confirmed'),
    'Pesananmu sedang diproses, mohon menunggu ya'
  );
  assert.equal(getCustomerStageNotificationText('completed'), null);
});

test('all Kayyisa female voice prompts use shared studio MP3 assets for consistent sound across devices', () => {
  assert.equal(getVoiceAudioUrl('welcome'), '/assets/audio/kayyisa-welcome.mp3');
  assert.equal(getVoiceAudioUrl('order_confirmed'), '/assets/audio/kayyisa-order-confirmed.mp3');
  assert.equal(getVoiceAudioUrl('order_processing'), '/assets/audio/kayyisa-order-processing.mp3');
  assert.equal(getVoiceAudioUrl('ready_for_pickup'), '/assets/audio/kayyisa-ready-for-pickup.mp3');
  assert.equal(getVoiceConfig('welcome').audioUrl, VOICE_AUDIO_URLS.welcome);
  assert.equal(getVoiceConfig('order_confirmed').audioUrl, VOICE_AUDIO_URLS.order_confirmed);
  assert.equal(getVoiceConfig('order_processing').audioUrl, VOICE_AUDIO_URLS.order_processing);
  assert.equal(getVoiceConfig('ready_for_pickup').audioUrl, VOICE_AUDIO_URLS.ready_for_pickup);
});

test('ready_for_pickup voice config and pickup_ready stage return the requested Indonesian message and chime', () => {
  const cfg = getVoiceConfig('ready_for_pickup');
  assert.equal(cfg.kind, 'ready_for_pickup');
  assert.equal(cfg.voiceProfile, 'adult_female');
  assert.equal(cfg.text, 'Pesanan kamu sudah bisa dijemput, nih. Kami tunggu ya.');
  assert.equal(cfg.text, ORDER_READY_FOR_PICKUP_VOICE_TEXT);
  assert.equal(
    getCustomerStageNotificationText('pickup_ready'),
    'Pesanan kamu sudah bisa dijemput, nih. Kami tunggu ya.'
  );
  const pickupSteps = getCustomerOrderToneSteps('pickup_ready');
  assert.ok(pickupSteps.length >= 4);
});

