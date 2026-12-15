import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALL_ACTIVITIES,
  ON_CAMPUS_ACTIVITIES,
  SONIPAT_ACTIVITIES,
  DELHI_ACTIVITIES,
  READY_MADE_COMBOS,
  scoreActivity,
  getSmartRecommendations,
} from '../shared/activityLibrary.ts';

test('Activity Library contains 400+ unique on-campus, Sonipat, and Delhi plans', () => {
  assert.ok(ON_CAMPUS_ACTIVITIES.length >= 20, 'Should have at least 20 on-campus activities');
  assert.ok(SONIPAT_ACTIVITIES.length >= 8, 'Should have Sonipat activities');
  assert.ok(DELHI_ACTIVITIES.length >= 10, 'Should have Delhi activities');
  assert.ok(ALL_ACTIVITIES.length >= 400, `Expected at least 400 total activities, got ${ALL_ACTIVITIES.length}`);
  const uniqueIds = new Set(ALL_ACTIVITIES.map((a) => a.activityId));
  assert.equal(uniqueIds.size, ALL_ACTIVITIES.length, 'Every activity must have a unique activityId');
  assert.ok(READY_MADE_COMBOS.length >= 5, 'Should have ready-made combos');
});

test('Bored user with ₹100 on campus prioritizes nearby low-cost campus activities', () => {
  const result = getSmartRecommendations({
    mood: 'Bored',
    maxBudget: 100,
    allowOffCampus: false,
    isSpontaneousNow: true,
  });

  assert.ok(result.rankedActivities.length > 0);
  // All top recommendations should be on-campus and under ₹100
  for (const act of result.rankedActivities) {
    assert.equal(act.locationType, 'on_campus', `Expected on_campus but got ${act.locationType}`);
    assert.ok(act.minimumBudget <= 100, `Activity ${act.activityName} exceeds budget`);
  }
});

test('Adventurous user with ₹1,000 open to off-campus receives Sonipat and Delhi outings', () => {
  const result = getSmartRecommendations({
    mood: 'Adventurous',
    maxBudget: 1000,
    allowOffCampus: true,
    isSpontaneousNow: false,
  });

  assert.ok(result.rankedActivities.length > 0);
  const hasOffCampus = result.rankedActivities.some(
    (act) => act.locationType === 'delhi_ncr' || act.locationType === 'sonipat_murthal'
  );
  assert.ok(hasOffCampus, 'Should include off-campus adventures for high-budget travel explorer');
});

test('Weighted scoring applies custom weights predictably', () => {
  const sampleActivity = ALL_ACTIVITIES.find((a) => a.activityId === 'ashoka_walk_campus')!;

  const highMoodWeight = scoreActivity(
    sampleActivity,
    { mood: 'Chill' },
    { moodMatch: 0.8, budgetMatch: 0.1, timeAndDuration: 0.05, locationMatch: 0.05, interestMatch: 0, groupSuitability: 0 }
  );

  assert.ok(highMoodWeight > 50, 'Scoring should reflect high weight on mood match');
});
