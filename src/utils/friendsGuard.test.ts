import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterToAcceptedFriends,
  getAcceptedFriendIdSet,
  partitionFriendOnlySelection,
} from './friendsGuard.ts';

test('getAcceptedFriendIdSet includes only connected friends', () => {
  const ids = getAcceptedFriendIdSet([
    { id: 2, connectionStatus: 'connected' },
    { id: 3, connectionStatus: 'pending_sent' },
    { id: 4, connectionStatus: 'pending_received' },
    { id: 5, connectionStatus: 'none' },
    { id: 6, connectionStatus: 'connected' },
  ]);

  assert.deepEqual([...ids].sort((a, b) => a - b), [2, 6]);
});

test('filterToAcceptedFriends excludes strangers and already-added IDs', () => {
  const people = [
    { id: 2, name: 'Diya' },
    { id: 3, name: 'Kabir' },
    { id: 9, name: 'Stranger' },
  ];
  const accepted = new Set([2, 3]);
  const exclude = new Set([2]);

  const result = filterToAcceptedFriends(people, accepted, exclude);
  assert.deepEqual(result.map((p) => p.id), [3]);
});

test('partitionFriendOnlySelection separates valid friends from non-friends and deduplicates', () => {
  const accepted = new Set([10, 12]);
  const res = partitionFriendOnlySelection([10, 10, 99, 12, 1, -5], accepted, 1);

  assert.deepEqual(res.allowedIds, [10, 12]);
  assert.deepEqual(res.rejectedIds, [99]);
});
