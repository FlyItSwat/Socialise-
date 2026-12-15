import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PERSONALITY_MCQ_QUESTIONS,
  computeBaselinePersonalityFromMcq,
} from './personalityQuiz.ts';

test('PERSONALITY_MCQ_QUESTIONS defines 6 crisp scannable scenario questions', () => {
  assert.equal(PERSONALITY_MCQ_QUESTIONS.length, 6);
  for (const q of PERSONALITY_MCQ_QUESTIONS) {
    assert.equal(q.options.length, 4);
    assert.ok(q.question.length > 10 && q.question.length < 110);
  }
});

test('computeBaselinePersonalityFromMcq distinguishes competitive high-energy vs quiet cafe profiles', () => {
  const sportyProfile = computeBaselinePersonalityFromMcq({
    q1_friday: 'turf_games',
    q2_role: 'organizer',
    q3_spot: 'courts_arcade',
    q4_crowd: 'love_mixers',
    q5_budget: 'moderate',
    q6_memory: 'friendly_win',
  });

  const chillProfile = computeBaselinePersonalityFromMcq({
    q1_friday: 'cafe_talk',
    q2_role: 'anchor',
    q3_spot: 'indie_roastery',
    q4_crowd: 'tight_circle',
    q5_budget: 'frugal',
    q6_memory: 'unhurried',
  });

  assert.equal(sportyProfile.competitiveVsRelaxed, 'competitive');
  assert.equal(sportyProfile.opennessToNewPeople, 'high');
  assert.ok(sportyProfile.preferredCategories.includes('Sports'));

  assert.equal(chillProfile.socialEnergy, 'introverted');
  assert.equal(chillProfile.competitiveVsRelaxed, 'relaxed');
  assert.equal(chillProfile.opennessToNewPeople, 'low');
  assert.equal(chillProfile.budgetPreference, 150);
  assert.notEqual(sportyProfile.archetype, chillProfile.archetype);
});
