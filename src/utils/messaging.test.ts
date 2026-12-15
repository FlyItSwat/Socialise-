import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildUnifiedInbox,
  enqueueNotificationToast,
  filterUnifiedInbox,
  formatRelativeMessageTime,
  mergeDirectMessage,
  mergeGroupMessage,
  NOTIFICATION_TOAST_DURATION_MS,
  sortConversationsByRecent,
} from './messaging.ts';
import type {
  DirectConversationSummary,
  DirectMessageItem,
  GroupItem,
  GroupMessageItem,
  NotificationItem,
} from '../types.ts';

test('mergeDirectMessage appends chronologically and dedupes by id', () => {
  const m1: DirectMessageItem = {
    id: 10,
    senderId: 1,
    recipientId: 2,
    content: 'First',
    isRead: true,
    createdAt: '2026-11-27T10:00:00.000Z',
  };
  const m2: DirectMessageItem = {
    id: 11,
    senderId: 2,
    recipientId: 1,
    content: 'Second',
    isRead: false,
    createdAt: '2026-11-27T10:02:00.000Z',
  };

  let list = mergeDirectMessage([], m2);
  list = mergeDirectMessage(list, m1);
  assert.deepEqual(list.map((m) => m.id), [10, 11]);

  // Idempotent duplicate update
  list = mergeDirectMessage(list, { ...m2, isRead: true });
  assert.equal(list.length, 2);
  assert.equal(list[1].isRead, true);
});

test('mergeGroupMessage appends chronologically and dedupes by id', () => {
  const g1: GroupMessageItem = {
    id: 1,
    userId: 1,
    senderName: 'Aarav',
    senderAvatar: null,
    content: 'Squad meeting at Chai Shai?',
    messageType: 'text',
    createdAt: '2026-11-27T10:00:00.000Z',
  };
  const g2: GroupMessageItem = {
    id: 2,
    userId: 2,
    senderName: 'Kabir',
    senderAvatar: null,
    content: 'On my way!',
    messageType: 'text',
    createdAt: '2026-11-27T10:01:00.000Z',
  };
  let list = mergeGroupMessage([], g2);
  list = mergeGroupMessage(list, g1);
  list = mergeGroupMessage(list, g2);
  assert.deepEqual(list.map((m) => m.id), [1, 2]);
});

test('enqueueNotificationToast dedupes seen ids and caps visible toasts', () => {
  const seen = new Set<number>();
  let queue: Array<{ notification: NotificationItem; appearedAt: number }> = [];

  for (let i = 1; i <= 4; i++) {
    const res = enqueueNotificationToast(
      queue,
      {
        id: i,
        type: 'direct_message',
        title: `Msg ${i}`,
        body: 'Hello',
        linkType: 'dm',
        linkId: 2,
        isRead: false,
        createdAt: '2026-11-27T10:00:00.000Z',
      },
      seen,
      3,
      1000 * i
    );
    assert.equal(res.added, true);
    queue = res.nextQueue;
    seen.add(i);
  }

  assert.equal(queue.length, 3);
  assert.deepEqual(queue.map((q) => q.notification.id), [2, 3, 4]);
  assert.equal(NOTIFICATION_TOAST_DURATION_MS, 6000);

  // Duplicate id should not re-add
  const dup = enqueueNotificationToast(queue, queue[0].notification, seen, 3, 5000);
  assert.equal(dup.added, false);
  assert.equal(dup.nextQueue.length, 3);
});

test('sortConversationsByRecent prioritizes latest messages then connected peers', () => {
  const items: DirectConversationSummary[] = [
    {
      peerId: 3,
      name: 'Zoya',
      username: 'zoya',
      avatarUrl: null,
      batch: 'UG 27',
      universityName: 'Ashoka',
      connectionStatus: 'none',
      lastMessage: null,
      lastMessageAt: null,
      lastMessageSenderId: null,
      unreadCount: 0,
    },
    {
      peerId: 2,
      name: 'Kabir',
      username: 'kabir',
      avatarUrl: null,
      batch: 'UG 26',
      universityName: 'Ashoka',
      connectionStatus: 'connected',
      lastMessage: 'Turf at 7?',
      lastMessageAt: '2026-11-27T10:05:00.000Z',
      lastMessageSenderId: 2,
      unreadCount: 1,
    },
    {
      peerId: 1,
      name: 'Aarav',
      username: 'aarav',
      avatarUrl: null,
      batch: 'UG 27',
      universityName: 'Ashoka',
      connectionStatus: 'connected',
      lastMessage: null,
      lastMessageAt: null,
      lastMessageSenderId: null,
      unreadCount: 0,
    },
  ];

  const sorted = sortConversationsByRecent(items);
  assert.deepEqual(sorted.map((s) => s.peerId), [2, 1, 3]);
  assert.equal(formatRelativeMessageTime('2026-11-27T10:04:40.000Z', new Date('2026-11-27T10:05:00.000Z').getTime()), 'Just now');
});

test('buildUnifiedInbox and filterUnifiedInbox combine Friends and Groups cleanly', () => {
  const dms: DirectConversationSummary[] = [
    {
      peerId: 2,
      name: 'Kabir Mehta',
      username: 'kabir_m',
      avatarUrl: null,
      batch: 'UG 26',
      universityName: 'Ashoka',
      connectionStatus: 'connected',
      lastMessage: 'Turf at 7?',
      lastMessageAt: '2026-11-27T10:05:00.000Z',
      lastMessageSenderId: 2,
      unreadCount: 1,
    },
  ];
  const groups: GroupItem[] = [
    {
      id: 9,
      name: 'Travel Buddies',
      tagline: 'Murthal & weekend escapes',
      description: '',
      groupType: 'private',
      joinPolicy: 'direct',
      avatarUrl: null,
      coverUrl: null,
      accentColor: '#FF4D29',
      sharedInterests: [],
      savedIdeas: [],
      expiresAt: null,
      isArchived: false,
      universityId: 1,
      universityName: 'Ashoka',
      creatorId: 1,
      myStatus: 'active',
      myRole: 'admin',
      unreadCount: 2,
      latestUpdate: null,
      members: [],
      pendingRequests: [],
      messages: [
        {
          id: 50,
          userId: 3,
          senderName: 'Meera Iyer',
          senderAvatar: null,
          content: 'Murthal at 11 PM?',
          messageType: 'text',
          createdAt: '2026-11-27T10:12:00.000Z',
        },
      ],
      activities: [],
      groupPolls: [],
    },
  ];

  const unified = buildUnifiedInbox(dms, groups, 1);
  assert.equal(unified.length, 2);
  assert.equal(unified[0].key, 'group:9');
  assert.equal(unified[1].key, 'dm:2');

  assert.equal(filterUnifiedInbox(unified, 'friends', '').length, 1);
  assert.equal(filterUnifiedInbox(unified, 'groups', '').length, 1);
  assert.equal(filterUnifiedInbox(unified, 'all', 'murthal').length, 1);
});
