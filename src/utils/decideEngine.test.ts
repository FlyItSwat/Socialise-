import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyEliminationVoteStep,
  decideForGroupNow,
  filterSoloActivities,
  getAutoTimeSlot,
  pickRandomDiceOutcome,
  pickWeightedSpinOutcome,
  tallyDecideSessionVotes,
} from './decideEngine.ts';
import { getLocalTodayDateStr } from './scheduleExperience.ts';
import { COLLECTIVE_MOODS } from '../shared/constants.ts';
import type { ActivitySummary } from '../types.ts';

test('getAutoTimeSlot maps hours accurately across day and night', () => {
  assert.equal(getAutoTimeSlot(new Date(2026, 0, 1, 8, 30)), 'morning');
  assert.equal(getAutoTimeSlot(new Date(2026, 0, 1, 14, 0)), 'afternoon');
  assert.equal(getAutoTimeSlot(new Date(2026, 0, 1, 19, 15)), 'evening');
  assert.equal(getAutoTimeSlot(new Date(2026, 0, 1, 23, 45)), 'night');
  assert.equal(getAutoTimeSlot(new Date(2026, 0, 1, 1, 15)), 'night');
});

test('decideForGroupNow strictly enforces campus-only and budget cap filters', () => {
  const recs = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'hungry',
    personMoods: [],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'night',
  });

  assert.ok(recs.length > 0, 'Expected at least 1 on-campus budget night option');
  for (const r of recs) {
    assert.equal(r.isOffCampus, false, `${r.title} must stay on campus`);
    assert.ok(r.estimatedBudget <= 200, `${r.title} exceeded ₹200 cap`);
  }
});

test('decideForGroupNow supports off-campus options when enabled', () => {
  const recs = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'hungry',
    personMoods: [],
    budgetCap: 500,
    allowOffCampus: true,
    timeSlot: 'night',
  });

  assert.ok(recs.some((r) => r.isOffCampus), 'Expected off-campus options when allowOffCampus=true');
});

test('decideForGroupNow reconciles mixed individual moods entered on one device', () => {
  const recs = decideForGroupNow({
    moodMode: 'individual',
    collectiveMood: 'bored',
    personMoods: [
      { id: '1', name: 'Ananya', mood: 'hungry' },
      { id: '2', name: 'Kabir', mood: 'chill' },
      { id: '3', name: 'Meera', mood: 'bored' },
    ],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'night',
  });

  assert.ok(recs.length >= 2);
  assert.ok(['curated-hostel-maggi-chai', 'curated-indie-movie'].includes(recs[0].id));
  assert.ok(recs[0].reasonSummary.includes('Fits all 3 moods'));
  assert.ok(recs[0].matchedMembers.length === 3);
  assert.ok(recs[0].moodFitBreakdown.length > 0);
});

test('filterSoloActivities filters sports, workshops, open_groups, and expired upcoming plans cleanly', () => {
  const todayStr = getLocalTodayDateStr();
  const base: Omit<ActivitySummary, 'id' | 'title' | 'category' | 'activityType' | 'groupId'> = {
    description: 'Open campus activity',
    moodTags: ['sporty'],
    date: todayStr,
    time: '18:00',
    timeSlot: 'evening',
    location: 'Campus',
    universityId: 1,
    universityName: 'Ashoka University',
    budgetPerPerson: 0,
    maxParticipants: 10,
    participantCount: 4,
    visibility: 'open_everyone',
    joinPolicy: 'direct',
    openToNewPeople: true,
    status: 'upcoming',
    imageUrl: null,
    organiserId: 2,
    organiserName: 'Kabir',
    organiserUsername: 'kabir_m',
    organiserAvatar: null,
    isParticipant: false,
    hasPendingRequest: false,
    hasPendingInvite: false,
  };

  const sample: ActivitySummary[] = [
    { ...base, id: 1, title: 'Turf Match', category: 'Sports', activityType: 'sports', groupId: 5 },
    { ...base, id: 2, title: 'Guitar Workshop', category: 'Music & Arts', activityType: 'event', groupId: null },
    { ...base, id: 3, title: 'Private Hangout', category: 'Food', activityType: 'hangout', groupId: 1, openToNewPeople: false, visibility: 'friends_only' },
    { ...base, id: 4, date: '2020-01-15', title: 'Expired Event', category: 'Sports', activityType: 'sports', groupId: 5 },
  ];

  assert.equal(filterSoloActivities(sample, 'all').length, 2);
  assert.deepEqual(filterSoloActivities(sample, 'sports').map((x) => x.id), [1]);
  assert.deepEqual(filterSoloActivities(sample, 'workshops').map((x) => x.id), [2]);
  assert.deepEqual(filterSoloActivities(sample, 'open_groups').map((x) => x.id), [1]);
});

test('decideForGroupNow always attaches Ashoka funKit details, duration, and feasibility labels', () => {
  const onCampusNight = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'hungry',
    personMoods: [],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'night',
  });

  assert.ok(onCampusNight.length > 0);
  for (const rec of onCampusNight) {
    assert.ok(rec.funKit.ashokaSpotDetail.length > 10);
    assert.ok(rec.funKit.carryItems.length >= 2, `${rec.title} should list carryItems`);
    assert.ok(rec.funKit.makeItFunTips.length >= 2, `${rec.title} should list makeItFunTips`);
    assert.ok(rec.durationLabel.length > 0);
    assert.ok(rec.durationMinutes > 0);
    assert.ok(rec.immediateFeasibilityLabel.length > 0);
  }
  assert.ok(
    onCampusNight.some((r) => r.location.length > 0),
    'Expected valid spot locations'
  );

  const offCampusNight = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'outgoing',
    personMoods: [],
    budgetCap: null,
    allowOffCampus: true,
    timeSlot: 'night',
  });
  assert.ok(
    offCampusNight.some((r) => r.isOffCampus || r.location.length > 0),
    'Expected valid off-campus or universal destinations'
  );
});

test('decideForGroupNow adapts rankings to selected group interests and skip/launch feedback', () => {
  const baseline = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'bored',
    personMoods: [],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'evening',
    selectedGroup: {
      id: 1,
      name: 'The Roomies',
      sharedInterests: ['Music', 'Arts and culture'],
      memberCount: 4,
    },
  });
  assert.ok(baseline.length > 0);
  const firstPickId = baseline[0].id;

  const afterSkipAndSportsLaunch = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'bored',
    personMoods: [],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'evening',
    selectedGroup: {
      id: 1,
      name: 'The Roomies',
      sharedInterests: ['Music', 'Arts and culture'],
      memberCount: 4,
    },
    sessionSkippedIds: [firstPickId],
    adaptiveSignals: [
      {
        groupId: 1,
        suggestionKey: 'curated-turf-football',
        category: 'Sports',
        isOffCampus: false,
        signal: 'launched',
      },
      {
        groupId: 1,
        suggestionKey: firstPickId,
        category: baseline[0].category,
        isOffCampus: false,
        signal: 'skipped',
      },
    ],
  });

  assert.notEqual(
    afterSkipAndSportsLaunch[0].id,
    firstPickId,
    'Adaptive model should pivot away from skipped top recommendation'
  );
});

test('decideForGroupNow returns 6 distinct plans and personalizes combos across different users', () => {
  const userOne = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'bored',
    personMoods: [],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'evening',
    userId: 1,
    userInterests: ['Music', 'Food'],
  });

  const userTwo = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'bored',
    personMoods: [],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'evening',
    userId: 2,
    userInterests: ['Sports', 'Gaming'],
  });

  assert.equal(userOne.length, 6, 'Should return best 6 recommendations');
  assert.equal(userTwo.length, 6, 'Should return best 6 recommendations');
  assert.equal(new Set(userOne.map((r) => r.id)).size, 6, 'All 6 picks must be unique');

  const idsOne = userOne.map((r) => r.id).join(',');
  const idsTwo = userTwo.map((r) => r.id).join(',');
  assert.notEqual(idsOne, idsTwo, 'Different users should receive different personalized 6-card combos');
});

test('decideForGroupNow supports all 12 collective moods and duration/travel/indoor filters', () => {
  assert.equal(COLLECTIVE_MOODS.length, 12);

  for (const mood of COLLECTIVE_MOODS) {
    const recs = decideForGroupNow({
      moodMode: 'collective',
      collectiveMood: mood.id,
      personMoods: [],
      budgetCap: null,
      allowOffCampus: true,
      timeSlot: 'evening',
    });
    assert.ok(recs.length >= 4, `Expected >=4 diverse picks for mood "${mood.id}"`);
  }

  const quickIndoor = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'productive',
    personMoods: [],
    budgetCap: 200,
    allowOffCampus: false,
    timeSlot: 'evening',
    durationMaxMinutes: 60,
    travelScope: 'campus_only',
    indoorOutdoor: 'indoor',
  });
  assert.ok(quickIndoor.length > 0);
  for (const r of quickIndoor) {
    assert.ok(r.durationMinutes <= 60, `${r.title} exceeded 60m cap`);
    assert.equal(r.isOffCampus, false);
    assert.ok(r.indoorOrOutdoor === 'indoor' || r.indoorOrOutdoor === 'both');
  }

  const nearbyOnly = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: 'explore',
    personMoods: [],
    budgetCap: null,
    allowOffCampus: true,
    timeSlot: 'evening',
    travelScope: 'sonipat_nearby',
  });
  for (const r of nearbyOnly) {
    assert.notEqual(r.travelScope, 'delhi_ncr');
  }
});

test('Step 5 decision mechanism helpers tally votes, run elimination rounds, and roll dice cleanly', () => {
  assert.equal(pickRandomDiceOutcome([]), null);
  assert.deepEqual(pickRandomDiceOutcome(['a', 'b', 'c', 'd', 'e', 'f'], () => 0), { face: 1, index: 0, item: 'a' });
  assert.deepEqual(pickWeightedSpinOutcome(['x', 'y', 'z'], () => 0.95), { face: 3, index: 2, item: 'z' });

  const shortlist = [
    { key: 'opt-1', title: 'Chai Shai' },
    { key: 'opt-2', title: 'Murthal' },
    { key: 'opt-3', title: 'Sports Turf' },
  ];
  const tally = tallyDecideSessionVotes(shortlist, [
    { userName: 'Ananya', votedOptionKey: 'opt-2' },
    { userName: 'Kabir', votedOptionKey: 'opt-2' },
    { userName: 'Meera', votedOptionKey: 'opt-1' },
  ]);
  assert.equal(tally.leaderKey, 'opt-2');
  assert.equal(tally.leaderVotes, 2);
  assert.equal(tally.isTie, false);
  assert.equal(tally.totalVotes, 3);

  const elim = applyEliminationVoteStep(shortlist, ['opt-1', 'opt-3']);
  assert.equal(elim.remaining.length, 1);
  assert.equal(elim.winner?.key, 'opt-2');
});



