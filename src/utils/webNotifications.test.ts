import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatOsNotificationPayload,
  shouldDispatchOsNotification,
} from './webNotifications';

test('formatOsNotificationPayload truncates long body cleanly and attaches PWA icons', () => {
  const longText = 'A'.repeat(200);
  const formatted = formatOsNotificationPayload({
    id: '42',
    title: '  Ananya sent you a message  ',
    body: longText,
  });
  assert.equal(formatted.tag, 'socialise-42');
  assert.equal(formatted.title, 'Ananya sent you a message');
  assert.equal(formatted.body.length, 140);
  assert.ok(formatted.body.endsWith('...'));
  assert.equal(formatted.icon, '/pwa-192x192.png');
});

test('shouldDispatchOsNotification allows granted unseen tags and blocks denied/duplicates', () => {
  const seen = new Set<string>(['socialise-1']);
  assert.equal(shouldDispatchOsNotification('granted', seen, 'socialise-2'), true);
  assert.equal(shouldDispatchOsNotification('granted', seen, 'socialise-1'), false);
  assert.equal(shouldDispatchOsNotification('default', seen, 'socialise-2'), false);
  assert.equal(shouldDispatchOsNotification('denied', seen, 'socialise-2'), false);
  assert.equal(shouldDispatchOsNotification('unsupported', seen, 'socialise-2'), false);
});
