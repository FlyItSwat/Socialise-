import test from 'node:test';
import assert from 'node:assert/strict';
import {
  filterAndRankLiveActivities,
  LiveActivityInput,
  rankCuratedRecommendations,
  RecommendationCriteria,
} from './recommendations';

const baseCriteria: RecommendationCriteria = {
  selectedMoods: [],
  userInterests: [],
  preferredCategories: [],
  maxBudget: null,
  timeSlot: 'any',
  category: 'All',
  groupSize: 'any',
  locationQuery: '',
  audience: 'all',
  userUniversityId: 1,
};

test('hungry mood with 300 budget ranks food and cafe runs at top', () => {
  const results = rankCuratedRecommendations({
    ...baseCriteria,
    selectedMoods: ['hungry'],
    userInterests: ['Food'],
    maxBudget: 300,
  });

  assert.ok(results.length > 0);
  assert.equal(results[0].category, 'Food');
  assert.ok(results.every((r) => r.estimatedBudget <= 300));
});

test('sporty mood prioritizes sports activities over food', () => {
  const results = rankCuratedRecommendations({
    ...baseCriteria,
    selectedMoods: ['sporty'],
    userInterests: ['Sports'],
  });

  assert.ok(results.length > 0);
  assert.equal(results[0].category, 'Sports');
});

test('different mood and time inputs produce distinct top recommendations', () => {
  const morningAdventure = rankCuratedRecommendations({
    ...baseCriteria,
    selectedMoods: ['adventurous'],
    timeSlot: 'morning',
  });
  const nightFood = rankCuratedRecommendations({
    ...baseCriteria,
    selectedMoods: ['hungry'],
    timeSlot: 'night',
  });

  assert.notEqual(morningAdventure[0].id, nightFood[0].id);
  assert.equal(morningAdventure[0].suggestedTimeSlot, 'morning');
  assert.equal(nightFood[0].suggestedTimeSlot, 'night');
});

test('live activity ranking respects campus, mood, and audience filters', () => {
  const liveActivities: LiveActivityInput[] = [
    {
      id: 1,
      title: 'Friends Dinner',
      description: 'Private dorm dinner',
      category: 'Food',
      moodTags: ['hungry'],
      date: '2026-11-26',
      time: '20:00',
      timeSlot: 'night',
      location: 'Campus Mess Lawn',
      universityId: 2,
      budgetPerPerson: 250,
      maxParticipants: 6,
      participantCount: 3,
      visibility: 'friends_only',
      joinPolicy: 'approval',
      openToNewPeople: false,
      status: 'upcoming',
      imageUrl: null,
      organiserId: 2,
      organiserName: 'Kabir',
      organiserUsername: 'kabir',
      organiserAvatar: null,
      universityName: 'Delhi University',
      groupId: null,
      isParticipant: false,
      hasPendingRequest: false,
      hasPendingInvite: false,
    },
    {
      id: 2,
      title: 'Open Turf Football',
      description: 'Need 3 more players',
      category: 'Sports',
      moodTags: ['sporty', 'social'],
      date: '2026-11-26',
      time: '18:00',
      timeSlot: 'evening',
      location: 'Ashoka Turf',
      universityId: 1,
      budgetPerPerson: 180,
      maxParticipants: 10,
      participantCount: 7,
      visibility: 'open_everyone',
      joinPolicy: 'direct',
      openToNewPeople: true,
      status: 'upcoming',
      imageUrl: null,
      organiserId: 3,
      organiserName: 'Meera',
      organiserUsername: 'meera',
      organiserAvatar: null,
      universityName: 'Ashoka University',
      groupId: null,
      isParticipant: false,
      hasPendingRequest: false,
      hasPendingInvite: false,
    },
  ];

  const newPeopleResults = filterAndRankLiveActivities(liveActivities, {
    ...baseCriteria,
    selectedMoods: ['sporty'],
    audience: 'new_people',
  });

  assert.equal(newPeopleResults.length, 1);
  assert.equal(newPeopleResults[0].id, 2);
  assert.ok(newPeopleResults[0].matchReasons.includes('Same campus'));
});
