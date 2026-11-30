import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampFloatingPosition,
  computePopoverAnchor,
  getDefaultFloatingPosition,
} from './floatingPosition';

test('clampFloatingPosition constrains coordinates strictly inside viewport bounds', () => {
  const topLeftClamped = clampFloatingPosition({
    x: -120,
    y: -50,
    width: 180,
    height: 46,
    viewportWidth: 390,
    viewportHeight: 844,
    margin: 8,
  });
  assert.deepEqual(topLeftClamped, { x: 8, y: 8 });

  const bottomRightClamped = clampFloatingPosition({
    x: 900,
    y: 1200,
    width: 180,
    height: 46,
    viewportWidth: 390,
    viewportHeight: 844,
    margin: 8,
  });
  assert.deepEqual(bottomRightClamped, { x: 202, y: 790 });
});

test('getDefaultFloatingPosition centers dock horizontally near bottom', () => {
  const pos = getDefaultFloatingPosition({
    width: 180,
    height: 46,
    viewportWidth: 390,
    viewportHeight: 844,
    bottomMargin: 12,
  });
  assert.deepEqual(pos, { x: 105, y: 786 });
});

test('computePopoverAnchor opens above dock when dock is lower, below when upper, and stays in screen', () => {
  const lowerAnchor = computePopoverAnchor({
    dockRect: { left: 10, top: 750, width: 200, height: 46 },
    popoverWidth: 300,
    popoverHeight: 240,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(lowerAnchor.x, 12); // clamped from negative left overflow
  assert.equal(lowerAnchor.y, 500); // 750 - 240 - 10

  const upperAnchor = computePopoverAnchor({
    dockRect: { left: 180, top: 20, width: 200, height: 46 },
    popoverWidth: 300,
    popoverHeight: 240,
    viewportWidth: 390,
    viewportHeight: 844,
  });
  assert.equal(upperAnchor.x, 78); // 390 - 300 - 12 right-clamped
  assert.equal(upperAnchor.y, 76); // 20 + 46 + 10
});
