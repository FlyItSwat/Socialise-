import test from 'node:test';
import assert from 'node:assert/strict';
import { computeGroupRecommendations, summarizeGroupPreferences } from './groupRecommendations.ts';

test('summarizeGroupPreferences derives conservative group budget cap from lowest member budget', () => {
  const summary = summarizeGroupPreferences(
    [
      {
        userId: 1,
        name: 'Ananya Sharma',
        interests: ['Food', 'Music'],
        preferredCategories: ['Food', 'Cafes'],
        budgetPreference: 200,
        availabilitySlots: ['evening', 'night'],
      },
      {
        userId: 2,
        name: 'Kabir Mehta',
        interests: ['Food', 'Sports'],
        preferredCategories: ['Sports', 'Food'],
        budgetPreference: 500,
        availabilitySlots: ['evening'],
      },
    ],
    null
  );

  assert.equal(summary.memberCount, 2);
  assert.equal(summary.comfortableBudgetCap, 230); // 200 * 1.15
  assert.equal(summary.topInterests[0], 'Food');
  assert.equal(summary.sharedCategories[0], 'Food');
});

test('computeGroupRecommendations ranks options matching collective group preferences and mood', () => {
  const result = computeGroupRecommendations({
    members: [
      {
        userId: 1,
        name: 'Ananya Sharma',
        interests: ['Sports', 'Fitness'],
        preferredCategories: ['Sports'],
        budgetPreference: 300,
        availabilitySlots: ['evening'],
      },
      {
        userId: 2,
        name: 'Kabir Mehta',
        interests: ['Sports', 'Outdoor activities'],
        preferredCategories: ['Sports'],
        budgetPreference: 250,
        availabilitySlots: ['evening'],
      },
    ],
    mood: 'sporty',
    timeSlot: 'evening',
    maxBudgetOverride: null,
  });

  assert.ok(result.recommendations.length > 0);
  assert.equal(result.recommendations[0].category, 'Sports');
  assert.ok(result.recommendations[0].matchedMembers.includes('Ananya'));
  assert.ok(result.recommendations[0].matchedMembers.includes('Kabir'));
});
