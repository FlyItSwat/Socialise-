import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyRecommendationFeedback,
  buildAdaptiveContextGreeting,
  computeFriendCompatibility,
  computeSocialMomentum,
  computeSquadChemistry,
  createDefaultSocialProfile,
  rankAdaptiveRecommendations,
  resetLearnedSocialPreferences,
} from './socialIntelligence.ts';
import type { GroupItem, TemporaryActivityGroupItem } from '../types.ts';

test('applyRecommendationFeedback adapts budget, weights, and resets cleanly', () => {
  const base = createDefaultSocialProfile(1, {
    interests: ['Food', 'Sports'],
    preferredSpendingMax: 500,
  });

  // Too expensive lowers spending cap and increases budget_conscious weight
  const cheaper = applyRecommendationFeedback(base, {
    suggestionKey: 'curated-live-gig',
    title: 'Ashoka Shuttle -> Majnu Ka Tila',
    category: 'Nightlife & Social',
    estimatedBudget: 550,
    isOffCampus: true,
    reason: 'too_expensive',
  });
  assert.equal(cheaper.preferredSpendingMax, 500);

  const evenCheaper = applyRecommendationFeedback(cheaper, {
    suggestionKey: 'curated-dessert-outing',
    title: 'TDI Mall Waffle Run',
    category: 'Food',
    estimatedBudget: 350,
    isOffCampus: true,
    reason: 'too_expensive',
  });
  assert.equal(evenCheaper.preferredSpendingMax, 300);
  assert.ok((evenCheaper.learnedWeights['pref:budget_conscious'] ?? 0) > 0);

  // Loved boosts category and adds favourite experience
  const loved = applyRecommendationFeedback(evenCheaper, {
    suggestionKey: 'curated-badminton-doubles',
    title: 'Sports Block Squash, Badminton & Snooker Doubles',
    category: 'Sports',
    estimatedBudget: 0,
    isOffCampus: false,
    reason: 'loved',
  });
  assert.equal(loved.learnedWeights['cat:Sports'], 15);
  assert.ok(loved.favouriteExperiences.includes('Sports Block Squash, Badminton & Snooker Doubles'));
  assert.ok(loved.favouriteActivities.includes('Sports'));

  // Already done suppresses repeat
  const alreadyDone = applyRecommendationFeedback(loved, {
    suggestionKey: 'curated-badminton-doubles',
    title: 'Sports Block Squash, Badminton & Snooker Doubles',
    category: 'Sports',
    estimatedBudget: 0,
    isOffCampus: false,
    reason: 'already_done',
  });
  assert.equal(alreadyDone.learnedWeights['tried:curated-badminton-doubles'], -25);

  // Too far adds on-campus bias
  const tooFar = applyRecommendationFeedback(alreadyDone, {
    suggestionKey: 'curated-dhaba-run',
    title: 'NH-44 Murthal Dhaba & Tandoori Run',
    category: 'Food',
    estimatedBudget: 250,
    isOffCampus: true,
    reason: 'too_far',
  });
  assert.equal(tooFar.learnedWeights['pref:on_campus_bias'], 18);

  // Reset clears learned data while keeping core interests & explicit spending range intact
  const reset = resetLearnedSocialPreferences(tooFar);
  assert.deepEqual(reset.learnedWeights, {});
  assert.deepEqual(reset.triedActivities, []);
  assert.deepEqual(reset.rejectedActivities, []);
  assert.deepEqual(reset.favouriteExperiences, []);
  assert.deepEqual(reset.interests, ['Food', 'Sports']);
});

test('rankAdaptiveRecommendations adapts across with_people, meet_people, and just_me modes', () => {
  const profile = createDefaultSocialProfile(1, {
    interests: ['Sports', 'Food'],
    preferredSpendingMax: 250,
    competitiveVsRelaxed: 'competitive',
  });

  const tempGroups: TemporaryActivityGroupItem[] = [
    {
      id: 99,
      creatorId: 5,
      creatorName: 'Aarav Sen',
      creatorAvatarUrl: null,
      creatorBatch: 'UG 26',
      title: 'Beginner Badminton Doubles Tonight',
      activityType: 'sports',
      interestTag: 'Sports',
      skillLevel: 'beginner',
      dateTimeLabel: 'Tonight · 8:00 PM',
      location: 'Sports Complex Indoor Hall',
      maxMembers: 4,
      approvedCount: 1,
      description: 'Friendly doubles rallies.',
      openToNewcomers: true,
      status: 'open',
      isCreator: false,
      myRequestStatus: 'none',
      approvedMembers: [],
      pendingRequests: [],
      createdAt: new Date().toISOString(),
    },
  ];

  // Meet people surfaces matching open temporary activity groups
  const meetRecs = rankAdaptiveRecommendations({
    profile,
    mode: 'meet_people',
    intentPrompt: 'Find badminton people',
    tempGroups,
    hour: 19,
  });
  assert.equal(meetRecs.length, 3);
  assert.equal(meetRecs[0].source, 'temp_group');
  assert.match(meetRecs[0].whyItFits, /Sports/);
  assert.ok((meetRecs[0].logicReasons?.length ?? 0) >= 2);
  assert.ok(meetRecs[0].imageUrl);

  // With people highlights shared friend interests & respects budget
  const withPeopleRecs = rankAdaptiveRecommendations({
    profile,
    mode: 'with_people',
    intentPrompt: 'something competitive under ₹200',
    friendProfiles: [{ id: 2, name: 'Kabir Mehta', interests: ['Sports', 'Fitness'], budgetPreference: 150 }],
    hour: 18,
  });
  assert.equal(withPeopleRecs.length, 3);
  assert.ok(withPeopleRecs.every((c) => c.estimatedBudget <= 200));
  assert.ok(withPeopleRecs.some((c) => c.whyItFits.includes('Kabir') || c.category === 'Sports'));
  assert.ok(
    withPeopleRecs.every(
      (c) => (c.logicReasons?.length ?? 0) >= 3 && c.logicReasons!.every((r) => r.factor && r.detail)
    )
  );

  // Just me emphasizes low-pressure campus options
  const justMeRecs = rankAdaptiveRecommendations({
    profile: createDefaultSocialProfile(1, { interests: ['Music'], preferredSpendingMax: 150, socialEnergy: 'introverted' }),
    mode: 'just_me',
    intentPrompt: 'low pressure',
    hour: 16,
  });
  assert.equal(justMeRecs.length, 3);
  assert.ok(justMeRecs.every((c) => c.estimatedBudget <= 170));
  assert.ok(justMeRecs.every((c) => (c.logicReasons?.length ?? 0) >= 3));
});

test('buildAdaptiveContextGreeting reflects Friday evening, inactivity, and morning windows', () => {
  const fridayEvening = new Date('2026-12-04T18:30:00');
  const friGreeting = buildAdaptiveContextGreeting({
    userName: 'Shaunak Roy',
    now: fridayEvening,
    upcomingCount: 0,
    topInterests: ['Badminton', 'Cafes'],
  });
  assert.match(friGreeting.headline, /Friday evening/);

  const inactiveGreeting = buildAdaptiveContextGreeting({
    userName: 'Shaunak Roy',
    now: new Date('2026-12-07T14:00:00'),
    upcomingCount: 0,
    recentCompletedDaysAgo: 7,
    topInterests: ['Sports'],
  });
  assert.equal(inactiveGreeting.suggestedQuickMode, 'just_me');
  assert.match(inactiveGreeting.headline, /Quiet week/);
});

test('computeFriendCompatibility & computeSquadChemistry derive strictly from real signals', () => {
  const me = createDefaultSocialProfile(1, {
    interests: ['Football', 'Gaming', 'Food'],
    socialEnergy: 'balanced',
    preferredSpendingMax: 300,
  });

  const compat = computeFriendCompatibility({
    me,
    friend: { id: 3, name: 'Rohan Das', interests: ['Football', 'Food'], socialEnergy: 'balanced', budgetPreference: 250 },
    sharedHangoutsCount: 0,
  });
  assert.deepEqual(compat.sharedInterests, ['Football', 'Food']);
  assert.match(compat.summaryLine, /Football & Food/);

  const squad: GroupItem = {
    id: 10,
    name: 'RH-3 Late Crew',
    tagline: 'Chai & Catan',
    description: '',
    groupType: 'private',
    joinPolicy: 'direct',
    avatarUrl: null,
    coverUrl: null,
    accentColor: '#FF4D29',
    sharedInterests: ['Food', 'Gaming'],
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
      { userId: 1, role: 'admin', status: 'active', name: 'A', username: 'a', avatarUrl: null, batch: 'UG 27', bio: '', interests: ['Food'] },
      { userId: 2, role: 'member', status: 'active', name: 'B', username: 'b', avatarUrl: null, batch: 'UG 27', bio: '', interests: ['Gaming'] },
    ],
    pendingRequests: [],
    messages: [],
    activities: [
      {
        id: 1,
        title: 'Chai Shai Run',
        description: '',
        date: '2026-11-20',
        time: '23:00',
        timeSlot: 'night',
        location: 'Chai Shai',
        budgetPerPerson: 90,
        maxParticipants: 4,
        participantCount: 3,
        status: 'completed',
        category: 'Food',
        activityType: 'hangout',
        imageUrl: null,
        organiserId: 1,
        organiserName: 'A',
        isParticipant: true,
      },
    ],
    groupPolls: [],
  };

  const chemistry = computeSquadChemistry({
    group: squad,
    memberBudgets: [200, 150],
    memberEnergies: ['balanced', 'balanced'],
    gamesPlayed: 4,
    challengesCompleted: 2,
    memoriesCount: 3,
    rejectedCategories: ['Nightlife & Social'],
  });
  assert.equal(chemistry.typicalGroupSize, 2);
  assert.equal(chemistry.hangoutsCompleted, 1);
  assert.equal(chemistry.gamesPlayed, 4);
  assert.notEqual(chemistry.nextNewSuggestion.title, 'Chai Shai Run');
});

test('computeSocialMomentum unlocks earned achievement badges accurately', () => {
  const wrapped = computeSocialMomentum({
    activitiesCompleted: 5,
    activitiesTotal: 5,
    connectedFriendsCount: 3,
    gamesPlayedCount: 4,
    challengesCompletedCount: 2,
    memoriesCount: 2,
    distinctCategoriesCount: 3,
    topSquadName: 'RH-3 Late Crew',
    favouriteExperiences: ['Turf Football'],
    newInterestsDiscovered: ['Ultimate Frisbee'],
    userInterests: ['Sports', 'Food'],
  });

  assert.equal(wrapped.badges.length, 7);
  assert.ok(wrapped.badges.every((b) => b.unlocked === true));
  assert.equal(wrapped.topSquadName, 'RH-3 Late Crew');
  assert.ok(wrapped.recommendedNextWeek.length >= 2);
});
