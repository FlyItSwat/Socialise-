import test from 'node:test';
import assert from 'node:assert/strict';
import { parseSpontaneousPrompt, rankSpontaneousOptions } from './spontaneousEngine';

test('parseSpontaneousPrompt extracts groupSize, budget, scope, and mood accurately', () => {
  const parsed = parseSpontaneousPrompt('4 of us hungry for maggi under 150 on campus right now');
  assert.equal(parsed.groupSize, 4);
  assert.equal(parsed.budgetCap, 150);
  assert.equal(parsed.travelScope, 'campus_only');
  assert.equal(parsed.mood, 'hungry');
});

test('parseSpontaneousPrompt handles free & sporty turf query', () => {
  const parsed = parseSpontaneousPrompt('bored free football turf for 6 friends');
  assert.equal(parsed.budgetCap, 0);
  assert.equal(parsed.mood, 'energetic');
  assert.equal(parsed.groupSize, 6);
});

test('rankSpontaneousOptions surfaces relevant food pick for hungry budget query', () => {
  const res = rankSpontaneousOptions({
    user: {
      name: 'Ananya',
      interests: ['Food & Dhabas'],
      preferredCategories: ['Food'],
      budgetPreference: 150,
    },
    prompt: '4 of us want cheap chai or maggi under 120 on campus',
    hour: 22,
  });

  assert.ok(res.topPick.title.length > 0);
  assert.equal(res.topPick.isOffCampus, false);
  assert.ok(res.topPick.estimatedBudget <= 120);
  assert.ok(res.alternatives.length >= 1);
});

test('rankSpontaneousOptions respects excludeIds when cycling next idea', () => {
  const first = rankSpontaneousOptions({
    user: {
      name: 'Ananya',
      interests: ['Sports'],
      preferredCategories: ['Sports'],
      budgetPreference: 300,
    },
    moodOverride: 'bored',
    hour: 18,
  });

  const second = rankSpontaneousOptions({
    user: {
      name: 'Ananya',
      interests: ['Sports'],
      preferredCategories: ['Sports'],
      budgetPreference: 300,
    },
    moodOverride: 'bored',
    excludeIds: [first.topPick.id],
    hour: 18,
  });

  assert.notEqual(second.topPick.id, first.topPick.id);
});
