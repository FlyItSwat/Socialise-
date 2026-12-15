import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDecideShortlistFromCards,
  buildMemberReasoningSummary,
  buildPersonalizedFallbackCards,
  buildScopedPlanPayload,
  buildTargetCompatibility,
  filterVisibleExternalVotes,
  selectAdaptiveConciergeModel,
  type ConciergeCardOption,
} from './conciergeFlow.ts';
import type { GroupItem } from '../types.ts';

const sampleCard: ConciergeCardOption = {
  id: 'chai-matcha-1',
  title: 'Iced Matcha & Vinyl Walk',
  description: 'Grab iced drinks at Central Perk and stroll Central Lawn.',
  category: 'Cafes',
  location: 'Central Perk Courtyard',
  estimatedBudget: 160,
  durationMinutes: 45,
  suggestedTimeSlot: 'evening',
  isOffCampus: false,
  moodTags: ['chill', 'coffee'],
  whyItFits: 'Matches shared love for indie music and matcha',
  starterTip: 'Share a two-song queue while walking.',
};

const sampleGroup: GroupItem = {
  id: 42,
  name: 'North Quad Crew',
  tagline: 'Late night runs & bad jokes',
  description: 'Dorm floor squad',
  groupType: 'private',
  joinPolicy: 'direct',
  avatarUrl: null,
  coverUrl: null,
  accentColor: '#FF4D29',
  sharedInterests: ['Food', 'Gaming'],
  savedIdeas: [],
  defaultMood: 'Hungry',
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
    { userId: 1, role: 'admin', status: 'active', name: 'Shaunak', username: 'shaunak', avatarUrl: null, batch: 'UG 27', bio: '', interests: ['Gaming'] },
    { userId: 2, role: 'member', status: 'active', name: 'Riya', username: 'riya', avatarUrl: null, batch: 'UG 27', bio: '', interests: ['Food'] },
    { userId: 3, role: 'member', status: 'active', name: 'Kabir', username: 'kabir', avatarUrl: null, batch: 'UG 27', bio: '', interests: ['Food'] },
    { userId: 4, role: 'member', status: 'invited', name: 'Pending', username: 'pend', avatarUrl: null, batch: 'UG 27', bio: '', interests: [] },
  ],
  pendingRequests: [],
  messages: [],
  activities: [],
  groupPolls: [],
};

test('buildScopedPlanPayload strictly scopes group plans to friends_only and group member count', () => {
  const payload = buildScopedPlanPayload({
    card: sampleCard,
    mode: 'group',
    group: sampleGroup,
    selectedFriendIds: [],
    startNow: true,
  });
  assert.equal(payload.visibility, 'friends_only');
  assert.equal(payload.openToNewPeople, false);
  assert.equal(payload.groupId, 42);
  assert.equal(payload.maxParticipants, 3); // 3 active members, excludes invited user 4
  assert.deepEqual(payload.inviteeIds, []);
});

test('buildScopedPlanPayload strictly scopes 1-on-1 friend plans to friends_only with maxParticipants=2', () => {
  const payload = buildScopedPlanPayload({
    card: sampleCard,
    mode: 'friend',
    group: null,
    selectedFriendIds: [19],
    startNow: true,
  });
  assert.equal(payload.visibility, 'friends_only');
  assert.equal(payload.openToNewPeople, false);
  assert.equal(payload.groupId, null);
  assert.equal(payload.maxParticipants, 2);
  assert.deepEqual(payload.inviteeIds, [19]);
  assert.deepEqual(payload.extraFriendIds, [19]);
});

test('buildTargetCompatibility computes shared interests and incorporates saved personality notes', () => {
  const summary = buildTargetCompatibility({
    mode: 'friend',
    me: { name: 'Shaunak', interests: ['Indie Music', 'Matcha', 'Football'], budgetPreference: 300, bio: '' },
    group: null,
    selectedFriends: [
      { id: 7, name: 'Riya Kapoor', batch: 'UG 27', bio: 'Music & art', interests: ['Matcha', 'Photography', 'Indie Music'] },
    ],
    personalityNotes: { 'friend:7': 'Prefers quiet spots, vegetarian' },
  });
  assert.equal(summary.displayTitle, 'Riya Kapoor');
  assert.deepEqual(summary.sharedInterests, ['Matcha', 'Indie Music']);
  assert.match(summary.compatibilityPitch, /Prefers quiet spots/);
});

test('buildPersonalizedFallbackCards always yields 3 distinct tailored cards and mentions member likes explicitly', () => {
  const res = buildPersonalizedFallbackCards({
    prompt: 'cheap late night food under 200',
    me: { name: 'Shaunak', interests: ['Gaming'], preferredCategories: ['Food'], budgetPreference: 200 },
    targetName: 'North Quad Crew',
    sharedInterests: ['Food', 'Gaming'],
    personalityNotesText: 'Always hungry after 11 PM',
    memberTraits: [
      { name: 'Kabir Mehta', likes: ['Food', 'Sports'], vibeNote: 'Night Owl' },
      { name: 'Riya Kapoor', likes: ['Music', 'Cafes'] },
    ],
    groupSize: 4,
    filters: { budgetMax: 200 },
    hour: 23,
  });
  assert.equal(res.cards.length, 3);
  assert.match(res.answer, /Kabir likes Food & Sports/);
  assert.match(res.cards[0].whyItFits, /Kabir likes Food/);
  const uniqueTitles = new Set(res.cards.map((c) => c.title));
  assert.equal(uniqueTitles.size, 3);
  const shortlist = buildDecideShortlistFromCards(res.cards);
  assert.equal(shortlist.length, 3);
  assert.ok(shortlist.every((o) => typeof o.key === 'string' && typeof o.title === 'string'));
});

test('selectAdaptiveConciergeModel picks flash-lite MINIMAL for fast spontaneous prompts and upgrades for date/complex plans', () => {
  const fast = selectAdaptiveConciergeModel({
    prompt: 'Food right now',
    mode: 'friend',
    memberCount: 2,
    filters: { isDate: false },
  });
  assert.equal(fast.model, 'gemini-3.5-flash-lite');
  assert.equal(fast.thinkingLevel, 'MINIMAL');

  const deeper = selectAdaptiveConciergeModel({
    prompt: 'Plan a cozy coffee date that works for both of us tonight',
    mode: 'friend',
    memberCount: 2,
    filters: { isDate: true },
  });
  assert.equal(deeper.model, 'gemini-4-hydrogen');
  assert.equal(deeper.thinkingLevel, 'LOW');
});

test('filterVisibleExternalVotes clears active squad votes once a plan is completed or matched', () => {
  const sessions = [
    { id: 1, status: 'open', groupId: 42, lockedActivityId: null },
    { id: 2, status: 'open', groupId: 99, lockedActivityId: null },
    { id: 3, status: 'locked', groupId: 100, lockedActivityId: 500 },
  ];

  const afterChatPlan = filterVisibleExternalVotes({
    sessions,
    embeddedSessionIds: new Set(),
    dismissedSessionIds: new Set(),
    hasCompletedPlanInChat: true,
    activePlanGroupIds: new Set(),
  });
  assert.equal(afterChatPlan.length, 0);

  const withoutChatPlan = filterVisibleExternalVotes({
    sessions,
    embeddedSessionIds: new Set(),
    dismissedSessionIds: new Set(),
    hasCompletedPlanInChat: false,
    activePlanGroupIds: new Set([42]),
  });
  assert.deepEqual(
    withoutChatPlan.map((s) => s.id),
    [2]
  );

  const summary = buildMemberReasoningSummary('Shaunak', ['Music'], [
    { name: 'Kabir', likes: ['Sports', 'Chai'] },
  ]);
  assert.match(summary, /Kabir is into Sports & Chai/);
});

test('buildPersonalizedFallbackCards excludes previously shown titles on remix and attaches bestWindow', () => {
  const first = buildPersonalizedFallbackCards({
    prompt: 'Spontaneous evening hangout',
    me: { name: 'Shaunak', interests: ['Food', 'Music'], preferredCategories: [], budgetPreference: 300 },
    targetName: 'Solo / Open Campus',
    sharedInterests: ['Food'],
    personalityNotesText: '',
    groupSize: 3,
    hour: 18,
  });
  assert.equal(first.cards.length, 3);
  assert.ok(first.cards.every((c) => typeof c.bestWindow === 'string' && c.bestWindow.length > 0));

  const firstTitles = first.cards.map((c) => c.title);
  const remixed = buildPersonalizedFallbackCards({
    prompt: 'Spontaneous evening hangout',
    me: { name: 'Shaunak', interests: ['Food', 'Music'], preferredCategories: [], budgetPreference: 300 },
    targetName: 'Solo / Open Campus',
    sharedInterests: ['Food'],
    personalityNotesText: '',
    groupSize: 3,
    hour: 18,
    excludeTitles: firstTitles,
  });
  assert.equal(remixed.cards.length, 3);
  const overlap = remixed.cards.filter((c) => firstTitles.includes(c.title));
  assert.equal(overlap.length, 0);
});
