import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeParallaxOffset,
  computeScrollProgress,
  staggerDelayMs,
} from './motion.ts';

test('computeParallaxOffset clamps translation cleanly and returns bounded progress', () => {
  const bottom = computeParallaxOffset(900, 300, 900, 0.14, 24);
  assert.equal(bottom.progress, 0);
  assert.equal(bottom.translateY, -24);

  const center = computeParallaxOffset(300, 300, 900, 0.14, 24);
  assert.equal(center.progress, 0.5);
  assert.equal(center.translateY, 0);

  const top = computeParallaxOffset(-300, 300, 900, 0.14, 24);
  assert.equal(top.progress, 1);
  assert.equal(top.translateY, 24);
});

test('computeScrollProgress normalizes scroll fraction across zero and full height', () => {
  assert.equal(computeScrollProgress(0, 900, 900), 0);
  assert.equal(computeScrollProgress(500, 1900, 900), 0.5);
  assert.equal(computeScrollProgress(1500, 1900, 900), 1);
  assert.equal(computeScrollProgress(-20, 1900, 900), 0);
});

test('staggerDelayMs ramps smoothly and obeys cap', () => {
  assert.equal(staggerDelayMs(0), 0);
  assert.equal(staggerDelayMs(2, 50, 200), 100);
  assert.equal(staggerDelayMs(12, 50, 200), 200);
});
