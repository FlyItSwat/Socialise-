import test from 'node:test';
import assert from 'node:assert/strict';
import { buildBehaviouralNudges, isWithinQuietHours } from './behaviouralNudges.ts';
import { createDefaultSocialProfile } from './socialIntelligence.ts';
import type { ActivitySummary, ConnectionCandidate, DecideSessionItem, GroupItem } from '../types.ts';

test('isWithinQuietHours handles standard and midnight-wrapping windows', () => {
  assert.equal(isWithinQuietHours(23, 23, 7), true);
  assert.equal(isWithinQuietHours(3, 23, 7), true);
  assert.equal(isWithinQuietHours(7, 23, 7), false);
  assert.equal(isWithinQuietHours(15, 23, 7), false);
  assert.equal(isWithinQuietHours(4, 1, 8), true);
  assert.equal(isWithinQuietHours(10, 1, 8), false);
  assert.equal(isWithinQuietHours(10, 2, 2), false);
});

test('buildBehaviouralNudges respects quiet hours, nudge frequency, and dismissals', () => {
  const baseProfile = createDefaultSocialProfile(1, {
    quietHoursStart: 1,
    quietHoursEnd: 8,
    nudgeFrequency: 'balanced',
  });

  const oldGroup: GroupItem = {
    id: 7,
    name: 'Hostel Chai Gang',
    tagline: '',
    description: '',
    groupType: 'private',
    joinPolicy: 'direct',
    avatarUrl: null,
    coverUrl: null,
    accentColor: '#FF4D29',
    sharedInterests: ['Food'],
    savedIdeas: [],
    expiresAt: null,
    isArchived: false,
    universityId: 1,
    universityName: 'Ashoka University',
    creatorId: 1,
    myStatus: 'active',
    myRole: 'admin',
    unreadCount: 0,
    latestUpdate: null,
    members: [
      { userId: 1, role: 'admin', status: 'active', name: 'Me', username: 'me', avatarUrl: null, batch: 'UG 27', bio: '', interests: [] },
      { userId: 2, role: 'member', status: 'active', name: 'Riya', username: 'riya', avatarUrl: null, batch: 'UG 27', bio: '', interests: [] },
    ],
    pendingRequests: [],
    messages: [],
    activities: [
      {
        id: 11,
        title: 'Old Chai Run',
        description: '',
        date: '2026-10-01',
        time: '21:00',
        timeSlot: 'night',
        location: 'Chai Shai',
        budgetPerPerson: 60,
        maxParticipants: 4,
        participantCount: 2,
        status: 'completed',
        category: 'Food',
        activityType: 'hangout',
        imageUrl: null,
        organiserId: 1,
        organiserName: 'Me',
        isParticipant: true,
      },
    ],
    groupPolls: [],
  };

  const connections: ConnectionCandidate[] = [
    {
      id: 2,
      name: 'Riya Kapoor',
      username: 'riya',
      avatarUrl: null,
      universityId: 1,
      universityName: 'Ashoka University',
      batch: 'UG 27',
      bio: '',
      interests: ['Badminton', 'Cafes'],
      sharedInterests: ['Badminton'],
      connectionStatus: 'connected',
    },
  ];

  const activeDecide: DecideSessionItem[] = [
    {
      id: 88,
      groupId: 7,
      groupName: 'Hostel Chai Gang',
      creatorId: 1,
      creatorName: 'Me',
      title: 'Friday Night Pick',
      status: 'voting',
      votingMode: 'vote',
      constraints: { timeSlot: 'night', maxBudget: 250, allowOffCampus: false },
      shortlist: [],
      responses: [],
      lockedSuggestionKey: null,
      lockedActivityId: null,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    },
  ];

  // Quiet hour blocks nudges
  const duringQuiet = buildBehaviouralNudges({
    profile: baseProfile,
    groups: [oldGroup],
    connections,
    activities: [],
    activeDecideSessions: activeDecide,
    now: new Date('2026-12-07T03:30:00'),
  });
  assert.equal(duringQuiet.length, 0);

  // Off frequency returns 0
  const turnedOff = buildBehaviouralNudges({
    profile: { ...baseProfile, nudgeFrequency: 'off' },
    groups: [oldGroup],
    connections,
    activities: [],
    activeDecideSessions: activeDecide,
    now: new Date('2026-12-07T16:30:00'),
  });
  assert.equal(turnedOff.length, 0);

  // Active hours return up to 2 nudges in balanced mode
  const balancedNudges = buildBehaviouralNudges({
    profile: baseProfile,
    groups: [oldGroup],
    connections,
    activities: [] as ActivitySummary[],
    activeDecideSessions: activeDecide,
    now: new Date('2026-12-07T16:30:00'),
  });
  assert.equal(balancedNudges.length, 2);
  assert.equal(balancedNudges[0].kind, 'decision_paralysis');
  assert.equal(balancedNudges[1].kind, 'inactive_squad');

  // Dismissed keys are filtered out cleanly
  const afterDismiss = buildBehaviouralNudges({
    profile: { ...baseProfile, dismissedNudgeKeys: ['decision_paralysis_88', 'inactive_squad_7'] },
    groups: [oldGroup],
    connections,
    activities: [] as ActivitySummary[],
    activeDecideSessions: activeDecide,
    now: new Date('2026-12-07T16:30:00'),
  });
  assert.ok(afterDismiss.every((n) => n.key !== 'decision_paralysis_88' && n.key !== 'inactive_squad_7'));
  assert.equal(afterDismiss[0].kind, 'shared_interest');
});
