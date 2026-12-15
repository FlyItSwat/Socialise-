import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAccurateNotifications,
  dedupeNotifications,
  getBirthdayCountdown,
  sortBirthdaysByUpcoming,
} from './accurateNotifications';
import type { ActivitySummary, BirthdayItem, NotificationItem } from '../types';

test('getBirthdayCountdown computes today, tomorrow, and next-year wrap correctly', () => {
  const ref = new Date(2026, 10, 28); // Nov 28, 2026
  const todayBday = getBirthdayCountdown('2004-11-28', ref);
  assert.equal(todayBday.daysUntil, 0);
  assert.equal(todayBday.isToday, true);
  assert.equal(todayBday.ageTurning, 22);

  const tomorrowBday = getBirthdayCountdown('2005-11-29', ref);
  assert.equal(tomorrowBday.daysUntil, 1);
  assert.equal(tomorrowBday.label, 'Tomorrow 🎉');

  const pastInYearBday = getBirthdayCountdown('2004-01-10', ref);
  assert.ok(pastInYearBday.daysUntil > 30);
});

test('sortBirthdaysByUpcoming orders closest birthdays first', () => {
  const ref = new Date(2026, 10, 28);
  const list: BirthdayItem[] = [
    { id: '1', userId: 1, personName: 'Later', birthDate: '2004-12-20', relation: 'Friend', giftNote: '', createdAt: '' },
    { id: '2', userId: 1, personName: 'Today', birthDate: '2004-11-28', relation: 'Bestie', giftNote: '', createdAt: '' },
    { id: '3', userId: 1, personName: 'Soon', birthDate: '2005-12-01', relation: 'Squad', giftNote: '', createdAt: '' },
  ];
  const sorted = sortBirthdaysByUpcoming(list, ref);
  assert.deepEqual(
    sorted.map((s) => s.personName),
    ['Today', 'Soon', 'Later']
  );
});

test('buildAccurateNotifications emits accurate real-state notifications without duplicates', () => {
  const ref = new Date(2026, 10, 28, 18, 0, 0);
  const birthdays: BirthdayItem[] = [
    {
      id: 'b1',
      userId: 1,
      personName: 'Ananya Iyer',
      birthDate: '2004-11-28',
      relation: 'RH-3 Bestie',
      giftNote: 'Cold brew',
      createdAt: '',
    },
  ];
  const activities = [
    {
      id: 99,
      title: 'Evening Chai Shai',
      description: 'Hot chai',
      category: 'Cafes',
      moodTags: ['chill'],
      date: '2026-11-28',
      time: '19:00',
      timeSlot: 'evening',
      location: 'AC04 Atrium',
      universityId: 1,
      universityName: 'Ashoka University',
      budgetPerPerson: 90,
      maxParticipants: 6,
      participantCount: 3,
      visibility: 'friends_only',
      joinPolicy: 'direct',
      openToNewPeople: false,
      status: 'upcoming',
      activityType: 'hangout',
      imageUrl: null,
      organiserId: 1,
      organiserName: 'Aarav',
      organiserUsername: 'aarav',
      organiserAvatar: null,
      groupId: null,
      isParticipant: true,
      hasPendingRequest: false,
      hasPendingInvite: false,
    },
  ] as ActivitySummary[];

  const first = buildAccurateNotifications({
    activities,
    birthdays,
    dmUnreadCount: 2,
    currentUserId: 1,
    deliveredKeys: new Set(),
    referenceDate: ref,
  });

  assert.equal(first.newNotifications.length, 3);
  assert.ok(first.newNotifications.some((n) => n.title.includes('Ananya Iyer')));
  assert.ok(first.newNotifications.some((n) => n.title.includes('Evening Chai Shai')));
  assert.ok(first.newNotifications.some((n) => n.title.includes('2 unread')));

  // Second run with deliveredKeys must emit 0 duplicates
  const second = buildAccurateNotifications({
    activities,
    birthdays,
    dmUnreadCount: 2,
    currentUserId: 1,
    deliveredKeys: first.nextDeliveredKeys,
    referenceDate: ref,
  });
  assert.equal(second.newNotifications.length, 0);
});

test('dedupeNotifications collapses repeated notifications by id and fingerprint', () => {
  const items: NotificationItem[] = [
    {
      id: 1,
      type: 'activity_live',
      title: 'Live now: Matcha Run',
      body: 'Happening at Third Wave',
      linkType: 'activity',
      linkId: 42,
      isRead: false,
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 99,
      type: 'activity_live',
      title: 'Live now:  Matcha Run ',
      body: 'Happening at   Third Wave',
      linkType: 'activity',
      linkId: 42,
      isRead: false,
      createdAt: '2026-12-01T10:01:00Z',
    },
    {
      id: 2,
      type: 'dm_summary',
      title: '1 unread message',
      body: 'Tap to open chats',
      linkType: 'dm',
      linkId: null,
      isRead: false,
      createdAt: '2026-12-01T10:02:00Z',
    },
  ];
  const deduped = dedupeNotifications(items);
  assert.equal(deduped.length, 2);
  assert.deepEqual(deduped.map((n) => n.id), [1, 2]);
});
