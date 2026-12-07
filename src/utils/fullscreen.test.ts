import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canExitFullscreenInUi,
  isCurrentlyFullscreen,
  isDisplayModeFullscreen,
  resolveMandatoryFullscreenGate,
  shouldAttemptAutoFullscreen,
} from './fullscreen';
import { getVoiceConfig, pickVoiceDescriptorMatch } from './voice';

test('shouldAttemptAutoFullscreen triggers only once on initial access before user exit', () => {
  assert.equal(
    shouldAttemptAutoFullscreen({
      hasTriedInitial: false,
      hasUserExited: false,
      isAlreadyFullscreen: false,
    }),
    true
  );

  assert.equal(
    shouldAttemptAutoFullscreen({
      hasTriedInitial: true,
      hasUserExited: false,
      isAlreadyFullscreen: false,
    }),
    false
  );

  assert.equal(
    shouldAttemptAutoFullscreen({
      hasTriedInitial: false,
      hasUserExited: true,
      isAlreadyFullscreen: false,
    }),
    false
  );

  assert.equal(
    shouldAttemptAutoFullscreen({
      hasTriedInitial: false,
      hasUserExited: false,
      isAlreadyFullscreen: true,
    }),
    false
  );
});

test('resolveMandatoryFullscreenGate locks UI whenever supported browser is outside fullscreen', () => {
  assert.equal(
    resolveMandatoryFullscreenGate({
      supported: true,
      policyBlocked: false,
      isFullscreen: false,
      isOpeningView: false,
    }),
    true
  );

  assert.equal(
    resolveMandatoryFullscreenGate({
      supported: true,
      policyBlocked: false,
      isFullscreen: true,
      isOpeningView: false,
    }),
    false
  );

  assert.equal(
    resolveMandatoryFullscreenGate({
      supported: true,
      policyBlocked: true,
      isFullscreen: false,
      isOpeningView: false,
    }),
    false
  );

  assert.equal(
    resolveMandatoryFullscreenGate({
      supported: false,
      policyBlocked: false,
      isFullscreen: false,
      isOpeningView: false,
    }),
    false
  );

  assert.equal(
    resolveMandatoryFullscreenGate({
      supported: true,
      policyBlocked: false,
      isFullscreen: false,
      isOpeningView: true,
    }),
    false
  );

  assert.equal(canExitFullscreenInUi(), false);
  assert.equal(isDisplayModeFullscreen(), false);
  assert.equal(isCurrentlyFullscreen(), false);
});

test('getVoiceConfig uses polite adult female voice for both welcome and order confirmation', () => {
  const welcome = getVoiceConfig('welcome');
  assert.equal(welcome.voiceProfile, 'adult_female');
  assert.ok(
    welcome.pitch >= 0.95 && welcome.pitch <= 1.15,
    'welcome voice should use natural adult female pitch'
  );
  assert.ok(welcome.rate <= 1.0, 'welcome voice should use calm polite rate');
  assert.ok(welcome.text.toLowerCase().includes('selamat datang'));

  const orderConfirmed = getVoiceConfig('order_confirmed');
  assert.equal(orderConfirmed.voiceProfile, 'adult_female');
  assert.ok(
    orderConfirmed.pitch >= 0.95 && orderConfirmed.pitch <= 1.15,
    'order_confirmed should use natural polite adult female pitch'
  );
  assert.ok(orderConfirmed.rate <= 1.0, 'order_confirmed should use calm polite rate');
  assert.ok(orderConfirmed.text.includes('Anda'));
  assert.ok(orderConfirmed.text.toLowerCase().includes('menunggu konfirmasi dari admin'));
});

test('pickVoiceDescriptorMatch selects distinct voices for child_girl vs adult_female profiles', () => {
  const mockVoices = [
    { name: 'Ardhika Male Indonesian', lang: 'id-ID' },
    { name: 'Kayyisa Child Girl', lang: 'id-ID' },
    { name: 'Damayanti Indonesian Female', lang: 'id-ID' },
  ];

  const childIdx = pickVoiceDescriptorMatch(mockVoices, 'child_girl');
  const adultIdx = pickVoiceDescriptorMatch(mockVoices, 'adult_female');

  assert.equal(childIdx, 1);
  assert.equal(adultIdx, 2);
});
