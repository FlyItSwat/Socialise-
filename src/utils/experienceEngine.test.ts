import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURATED_SIDE_QUESTS,
  generateRealWorldExperiences,
  type ExperienceGenerationParams,
} from './experienceEngine.ts';

test('CURATED_SIDE_QUESTS contains diverse authentic real-world quests with steps', () => {
  assert.ok(CURATED_SIDE_QUESTS.length >= 6);
  for (const quest of CURATED_SIDE_QUESTS) {
    assert.ok(quest.id.length > 0);
    assert.ok(quest.title.length > 0);
    assert.ok(quest.badgeLabel.length > 0);
    assert.ok(quest.steps.length >= 3);
    assert.ok(quest.surpriseTask.length > 0);
    assert.ok(quest.rewardCredits > 0);
  }
});

test('generateRealWorldExperiences creates complete structured experiences for groups', () => {
  const params: ExperienceGenerationParams = {
    situation: 'together',
    partySize: 4,
    locality: 'Koramangala',
    city: 'Bengaluru',
    availableMinutes: 120,
    budgetPerPerson: 250,
    travelDistance: 'walk',
    vibe: 'food_crawl',
    companionNames: ['Aarav', 'Diya', 'Rohan'],
  };

  const results = generateRealWorldExperiences(params);
  assert.equal(results.length, 3);

  const foodExp = results[0];
  assert.ok(foodExp.title.includes('Koramangala'));
  assert.equal(foodExp.situation, 'together');
  assert.ok(foodExp.itinerary.length >= 3);
  assert.ok(foodExp.costPerPerson <= 250);
  assert.ok(foodExp.sideQuestChallenge.missions.length >= 2);
  assert.ok(foodExp.whyInteresting.length > 0);
  assert.ok(foodExp.travelRequirement.length > 0);
  assert.ok(foodExp.involveOthersOption.length > 0);
});

test('generateRealWorldExperiences adapts to solo explorer without breaking', () => {
  const params: ExperienceGenerationParams = {
    situation: 'alone',
    partySize: 1,
    locality: 'Bandra West',
    city: 'Mumbai',
    availableMinutes: 60,
    budgetPerPerson: 0,
    travelDistance: 'walk',
    vibe: 'photo_hunt',
  };

  const results = generateRealWorldExperiences(params);
  assert.ok(results.length >= 3);

  const photoExp = results[1];
  assert.equal(photoExp.situation, 'alone');
  assert.equal(photoExp.costPerPerson, 0);
  assert.ok(photoExp.title.includes('Bandra West'));
  assert.ok(photoExp.sideQuestChallenge.missions.length >= 2);
});

test('generateRealWorldExperiences respects unexpectedOnly toggle', () => {
  const params: ExperienceGenerationParams = {
    situation: 'together',
    partySize: 3,
    locality: 'Connaught Place',
    city: 'New Delhi',
    availableMinutes: 90,
    budgetPerPerson: 150,
    travelDistance: 'nearby',
    unexpectedOnly: true,
  };

  const results = generateRealWorldExperiences(params);
  assert.ok(results.some((r) => r.isUnexpected === true));
});
