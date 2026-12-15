import test from 'node:test';
import assert from 'node:assert/strict';
import {
  deriveTimeSlot,
  isSafeDisplayUrl,
  validateEmail,
  validateImageDataUrl,
  validateUsername,
} from './validation';

test('validateEmail and validateUsername handle valid and invalid inputs', () => {
  assert.equal(validateEmail('ananya@ashoka.edu.in'), true);
  assert.equal(validateEmail('not-an-email'), false);

  assert.equal(validateUsername('ananya_s'), true);
  assert.equal(validateUsername('ab'), false);
  assert.equal(validateUsername('bad user!'), false);
});

test('deriveTimeSlot maps 24h strings accurately', () => {
  assert.equal(deriveTimeSlot('06:30'), 'morning');
  assert.equal(deriveTimeSlot('14:15'), 'afternoon');
  assert.equal(deriveTimeSlot('18:45'), 'evening');
  assert.equal(deriveTimeSlot('22:00'), 'night');
});

test('validateImageDataUrl enforces mime type and blocks invalid schemes', () => {
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const ok = validateImageDataUrl(tinyPng);
  assert.equal(ok.valid, true);
  assert.equal(ok.mimeType, 'image/png');

  const badSvg = validateImageDataUrl('data:image/svg+xml;base64,PHN2Zz4=');
  assert.equal(badSvg.valid, false);
});

test('isSafeDisplayUrl blocks javascript: and data: XSS URLs', () => {
  assert.equal(isSafeDisplayUrl('/api/images/42?token=abc'), true);
  assert.equal(isSafeDisplayUrl('/src/assets/images/demo.jpg'), true);
  assert.equal(isSafeDisplayUrl('javascript:alert(1)'), false);
  assert.equal(isSafeDisplayUrl('data:text/html,<script>alert(1)</script>'), false);
});
