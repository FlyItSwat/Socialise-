import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildMoodDiscoveryDeck,
  computeWeeklySocialHighlights,
  DAILY_VIBES,
  filterPeersByMood,
  getDailyCampusQuestionForDate,
  getMealCallContext,
  getMealCallPreset,
  getPartnerSpotStatus,
  getVibeDefinition,
  isConfessionVisibleToUser,
  isPeerVisibleToViewer,
  MEAL_CALL_PRESETS,
  normalizeDailyMood,
} from './campusHelpers.ts';

test('DAILY_VIBES includes all 7 signature moods requested', () => {
  const labels = DAILY_VIBES.map((v) => v.id);
  assert.deepEqual(labels, [
    'Bored',
    'Hungry',
    'Adventurous',
    'Social',
    'Lazy',
    'Competitive',
    'Want to meet people',
  ]);
});

test('normalizeDailyMood maps legacy Chill/Productive gracefully', () => {
  assert.equal(normalizeDailyMood('Chill'), 'Lazy');
  assert.equal(normalizeDailyMood('Productive'), 'Want to meet people');
  assert.equal(normalizeDailyMood('Competitive'), 'Competitive');
  assert.equal(normalizeDailyMood('Want to meet people'), 'Want to meet people');
});

test('filterPeersByMood matches normalized daily moods accurately', () => {
  const peers = [
    { userId: 2, name: 'Kabir', username: 'kabir', avatarUrl: null, batch: '26', mood: 'Hungry' as const, note: '', createdAt: '' },
    { userId: 3, name: 'Meera', username: 'meera', avatarUrl: null, batch: '27', mood: 'Lazy' as const, note: '', createdAt: '' },
    { userId: 4, name: 'Rohan', username: 'rohan', avatarUrl: null, batch: '28', mood: 'Hungry' as const, note: '', createdAt: '' },
  ];
  const hungryPeers = filterPeersByMood(peers, 'Hungry');
  assert.equal(hungryPeers.length, 2);
  assert.deepEqual(hungryPeers.map((p) => p.name), ['Kabir', 'Rohan']);
});

test('isPeerVisibleToViewer enforces open, campus, and friends-only privacy controls', () => {
  assert.equal(isPeerVisibleToViewer({ peerPrivacy: 'open', sameUniversity: false, isConnected: false }), true);
  assert.equal(isPeerVisibleToViewer({ peerPrivacy: 'campus', sameUniversity: true, isConnected: false }), true);
  assert.equal(isPeerVisibleToViewer({ peerPrivacy: 'campus', sameUniversity: false, isConnected: false }), false);
  assert.equal(isPeerVisibleToViewer({ peerPrivacy: 'friends', sameUniversity: true, isConnected: false }), false);
  assert.equal(isPeerVisibleToViewer({ peerPrivacy: 'friends', sameUniversity: true, isConnected: true }), true);
});

test('buildMoodDiscoveryDeck interleaves live plans, ideas, peers, and partner requests without duplicating', () => {
  const deck = buildMoodDiscoveryDeck({
    mood: 'Hungry',
    plans: [
      {
        id: 11,
        title: 'Late-Night Dhaba Run',
        description: 'Parathas & chai',
        category: 'Food',
        moodTags: ['hungry', 'social'],
        date: '2026-11-29',
        time: '21:30',
        timeSlot: 'night',
        location: 'Murthal',
        universityId: 1,
        universityName: 'Ashoka',
        budgetPerPerson: 250,
        maxParticipants: 6,
        participantCount: 3,
        visibility: 'open_everyone',
        joinPolicy: 'direct',
        openToNewPeople: true,
        status: 'ongoing',
        activityType: 'hangout',
        imageUrl: null,
        organiserId: 2,
        organiserName: 'Kabir',
        organiserUsername: 'kabir_m',
        organiserAvatar: null,
        groupId: null,
        isParticipant: false,
        hasPendingRequest: false,
        hasPendingInvite: false,
      },
    ],
    peers: [
      {
        userId: 2,
        name: 'Kabir',
        username: 'kabir_m',
        avatarUrl: null,
        batch: "UG '26",
        mood: 'Hungry',
        note: 'Craving Tuck Shop rolls',
        createdAt: new Date().toISOString(),
      },
    ],
    partnerRequests: [
      {
        id: 5,
        creatorId: 3,
        creatorName: 'Meera',
        creatorUsername: 'meera',
        creatorAvatarUrl: null,
        creatorBatch: "UG '27",
        activityCategory: 'eating',
        title: 'Dinner at Dhaba',
        description: '',
        location: 'Tuck Shop',
        timeSlot: 'Tonight',
        date: '2026-11-29',
        spotsTotal: 2,
        spotsTaken: 0,
        hasJoined: false,
        isCreator: false,
        joinedUsers: [],
        status: 'open',
        createdAt: new Date().toISOString(),
      },
    ],
    suggestions: [
      {
        id: 's1',
        title: 'Chai Shai Run',
        category: 'Food',
        location: 'Behind Mess',
        timeSlot: 'Right now',
        description: 'Quick chai',
        mood: 'Hungry',
      },
    ],
  });

  assert.equal(deck.length, 4);
  assert.deepEqual(deck.map((d) => d.kind), ['plan', 'idea', 'person', 'partner']);
  assert.equal(deck[0].kind === 'plan' && deck[0].activity.id, 11);
});

test('isConfessionVisibleToUser enforces public vs private anonymous tagging rules', () => {
  const publicConf = { targetUserId: null, isMine: false };
  const privateForMe = { targetUserId: 10, isMine: false };
  const privateForSomeoneElse = { targetUserId: 99, isMine: false };
  const sentByMe = { targetUserId: 99, isMine: true };

  assert.equal(isConfessionVisibleToUser(publicConf, 10, 'public'), true);
  assert.equal(isConfessionVisibleToUser(privateForMe, 10, 'public'), false);
  assert.equal(isConfessionVisibleToUser(privateForMe, 10, 'for_me'), true);
  assert.equal(isConfessionVisibleToUser(privateForSomeoneElse, 10, 'for_me'), false);
  assert.equal(isConfessionVisibleToUser(sentByMe, 10, 'sent_private'), true);
});

test('getPartnerSpotStatus computes remaining spots and full state accurately', () => {
  assert.deepEqual(getPartnerSpotStatus({ spotsTaken: 0, spotsTotal: 2, status: 'open' }), {
    spotsRemaining: 2,
    isFull: false,
    label: '2 spots open',
  });
  assert.deepEqual(getPartnerSpotStatus({ spotsTaken: 1, spotsTotal: 1, status: 'matched' }), {
    spotsRemaining: 0,
    isFull: true,
    label: 'Matched',
  });
});

test('getDailyCampusQuestionForDate returns deterministic daily question', () => {
  const q1 = getDailyCampusQuestionForDate('2026-11-29');
  const q2 = getDailyCampusQuestionForDate('2026-11-30');
  assert.ok(q1.key.length > 0 && q1.question.length > 10);
  assert.notEqual(q1.key, q2.key);
});

test('computeWeeklySocialHighlights never fabricates activity when counts are zero', () => {
  const empty = computeWeeklySocialHighlights({
    plansCreatedThisWeek: 0,
    activeParticipantsThisWeek: 0,
    spotCounts: [],
    hotTakeVotesThisWeek: 0,
    pollVotesThisWeek: 0,
    challengesCompletedThisWeek: 0,
    moodCheckinsToday: 0,
  });
  assert.equal(empty.hasRealActivity, false);
  assert.equal(empty.topCampusSpot, null);

  const real = computeWeeklySocialHighlights({
    plansCreatedThisWeek: 3,
    activeParticipantsThisWeek: 9,
    spotCounts: [
      { location: 'Tuck Shop', count: 2 },
      { location: 'Sports Block Turf 2', count: 5 },
    ],
    hotTakeVotesThisWeek: 4,
    pollVotesThisWeek: 6,
    challengesCompletedThisWeek: 1,
    moodCheckinsToday: 3,
  });
  assert.equal(real.hasRealActivity, true);
  assert.equal(real.topCampusSpot, 'Sports Block Turf 2');
});

test('getVibeDefinition falls back cleanly for unknown or legacy moods', () => {
  assert.equal(getVibeDefinition('Social').emoji, '🗣️');
  assert.equal(getVibeDefinition('Chill').id, 'Lazy');
  assert.equal(getVibeDefinition('Unknown').id, 'Social');
});

test('getMealCallContext maps time of day accurately to breakfast, lunch, snacks, dinner, and maggi', () => {
  assert.equal(getMealCallContext(8).mealType, 'breakfast');
  assert.equal(getMealCallContext(13).mealType, 'lunch');
  assert.equal(getMealCallContext(16).mealType, 'snacks');
  assert.equal(getMealCallContext(20).mealType, 'dinner');
  assert.equal(getMealCallContext(23).mealType, 'maggi');
  assert.equal(getMealCallContext(1).mealType, 'maggi');
  assert.equal(MEAL_CALL_PRESETS.length, 5);
  assert.equal(getMealCallPreset('snacks').label, 'Coffee & Snacks');
});

