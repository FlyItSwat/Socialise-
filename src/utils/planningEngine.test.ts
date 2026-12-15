import test from 'node:test';
import assert from 'node:assert/strict';
import type { AdaptiveRecommendationCard } from '../types.ts';
import {
  applyNegotiationSwap,
  applyRegenerateRefinement,
  enforceConstraintsAndRank,
  parsePlanningIntent,
  resolveGroupCompromise,
} from './planningEngine.ts';
import { buildPersonalizedComboCards } from './comboEngine.ts';

function makeCandidateCard(overrides: Partial<AdaptiveRecommendationCard>): AdaptiveRecommendationCard {
  return {
    id: `card-${Math.random()}`,
    suggestionKey: `key-${Math.random()}`,
    title: 'Sample Experience',
    description: 'Fun outing',
    category: 'Social',
    location: 'Indiranagar, Bengaluru',
    estimatedBudget: 250,
    durationMinutes: 75,
    suggestedTimeSlot: 'evening',
    isOffCampus: true,
    moodTags: ['social'],
    whyItFits: 'Fits group vibe',
    starterTip: 'Arrive early',
    bestWindow: 'Today · 7:00 PM',
    idealGroupSize: '4 people',
    source: 'google_place',
    exactVenue: 'Sample Venue',
    exactAddress: 'Indiranagar, Bengaluru',
    openNow: true,
    distanceKm: 1.5,
    venueRating: 4.5,
    ...overrides,
  };
}

test('Natural language intent engine extracts group size, budget, time, exclusions, and at most 1 clarifying question', () => {
  const specific = parsePlanningIntent('4 of us want to do something tonight under ₹300, 90 mins, not dinner');
  assert.equal(specific.groupSize, 4);
  assert.equal(specific.budgetMax, 300);
  assert.equal(specific.durationMinutes, 90);
  assert.equal(specific.scheduleMode, 'tonight');
  assert.ok(specific.excludedCategories.includes('restaurant'));
  assert.equal(specific.clarifyingQuestion, null);

  const vague = parsePlanningIntent('let us do something fun');
  assert.ok(typeof vague.clarifyingQuestion === 'string' && vague.clarifyingQuestion.length > 10);
  assert.ok(vague.quickReplies.length >= 2);

  const areaSwitch = parsePlanningIntent('I had planned to go to Indiranagar for coffee under 300');
  assert.equal(areaSwitch.targetLocationQuery, 'Indiranagar');
  assert.equal(areaSwitch.budgetMax, 300);
  assert.ok(areaSwitch.understoodChips.some((c) => /Area:\s*Indiranagar/i.test(c)));
});

test('MVP Scenario 1 & 2: ₹300 budget cap and 90-minute time limit strictly enforced', () => {
  const candidates = [
    makeCandidateCard({
      suggestionKey: 'expensive-dining',
      title: 'Fine Dining Tasting',
      exactVenue: 'Luxury Bistro',
      category: 'Food',
      estimatedBudget: 1200,
      durationMinutes: 90,
    }),
    makeCandidateCard({
      suggestionKey: 'too-long',
      title: 'Full Day Escape',
      exactVenue: 'Outskirts Resort',
      category: 'Outdoors & Travel',
      estimatedBudget: 250,
      durationMinutes: 210,
    }),
    makeCandidateCard({
      suggestionKey: 'arcade-fit',
      title: 'Bowling Bracket + Shake',
      exactVenue: 'Amoeba Bowling',
      category: 'Sports',
      estimatedBudget: 280,
      durationMinutes: 85,
    }),
    makeCandidateCard({
      suggestionKey: 'free-quest',
      title: 'Indiranagar Side-Lane Quest',
      exactVenue: '12th Main Trail',
      category: 'Social',
      estimatedBudget: 0,
      durationMinutes: 60,
    }),
    makeCandidateCard({
      suggestionKey: 'cafe-swap',
      title: 'Brew + Vinyl Swap',
      exactVenue: 'Third Wave Roasters',
      category: 'Cafes',
      estimatedBudget: 220,
      durationMinutes: 75,
    }),
  ];

  const result = enforceConstraintsAndRank(candidates, {
    budgetMax: 300,
    durationMaxMinutes: 90,
    radiusKm: 8,
    excludedCategories: [],
    indoorOutdoor: 'any',
    groupSize: 4,
  });

  assert.equal(result.cards.length, 3);
  assert.ok(result.cards.every((c) => c.estimatedBudget <= 300));
  assert.ok(result.cards.every((c) => c.durationMinutes <= 90));
  assert.equal(result.cards.some((c) => c.exactVenue === 'Luxury Bistro'), false);
  assert.equal(result.cards.some((c) => c.exactVenue === 'Outskirts Resort'), false);
  assert.deepEqual(
    result.cards.map((c) => c.cardRole),
    ['best_fit', 'budget_friendly', 'unexpected_pick']
  );
  assert.ok(result.cards.every((c) => Boolean(c.backupVenue?.name)));
});

test('MVP Scenario 3: Dislikes/excludes restaurants removes all restaurant-centric options', () => {
  const spots = [
    { name: 'Punjabi Dhaba Dinner', category: 'Food', area: 'Koramangala', distanceKm: 1.0, openNow: true },
    { name: 'Biryani Palace', category: 'Food', area: 'Koramangala', distanceKm: 1.2, openNow: true },
    { name: 'Board Game Parlour', category: 'Sports', area: 'Koramangala', distanceKm: 0.9, openNow: true },
    { name: 'Cubbon Heritage Walk', category: 'Outdoors & Travel', area: 'MG Road', distanceKm: 2.2, openNow: true },
    { name: 'Indie Bookshop & Vinyl', category: 'Social', area: 'Church St', distanceKm: 1.5, openNow: true },
  ];

  const cards = buildPersonalizedComboCards({
    userId: 42,
    locality: 'Koramangala',
    city: 'Bengaluru',
    mode: 'with_people',
    mood: 'Social',
    budgetMax: 400,
    excludedCategories: ['restaurant', 'dinner'],
    liveSpots: spots,
  });

  assert.ok(cards.length >= 2);
  assert.equal(
    cards.some((c) => /dhaba|biryani|food|dish crawl|restaurant/i.test(`${c.exactVenue} ${c.category} ${c.title}`)),
    false
  );
});

test('MVP Scenario 4: Closed venues (openNow === false) are strictly excluded', () => {
  const candidates = [
    makeCandidateCard({
      suggestionKey: 'closed-spot',
      title: 'Midnight Roasters',
      exactVenue: 'Closed Cafe',
      openNow: false,
      estimatedBudget: 200,
      durationMinutes: 60,
    }),
    makeCandidateCard({
      suggestionKey: 'open-spot',
      title: 'Open Arcade Hub',
      exactVenue: 'Timezone Hub',
      openNow: true,
      estimatedBudget: 250,
      durationMinutes: 75,
    }),
  ];

  const res = enforceConstraintsAndRank(candidates, {
    budgetMax: 300,
    durationMaxMinutes: 90,
    radiusKm: 8,
    excludedCategories: [],
    indoorOutdoor: 'any',
    groupSize: 3,
  });

  assert.equal(res.closedFilteredCount, 1);
  assert.equal(res.cards.length, 1);
  assert.equal(res.cards[0].exactVenue, 'Timezone Hub');
});

test('MVP Scenario 5: Group Intelligence resolves member disagreements (budget caps, setting, dealbreakers)', () => {
  const report = resolveGroupCompromise([
    {
      name: 'Shaunak',
      budgetMax: 600,
      interests: ['bowling', 'coffee'],
      indoorOutdoor: 'outdoor',
      dealbreakers: [],
    },
    {
      name: 'Meera',
      budgetMax: 250,
      interests: ['coffee', 'board games'],
      indoorOutdoor: 'indoor',
      dealbreakers: ['no restaurants'],
    },
    {
      name: 'Kabir',
      budgetMax: 400,
      interests: ['arcade', 'bowling'],
      dealbreakers: ['no bars'],
    },
  ]);

  assert.equal(report.effectiveBudgetCap, 250);
  assert.ok(report.hardExclusions.includes('restaurant'));
  assert.ok(report.hardExclusions.includes('bar'));
  assert.equal(report.requiredSetting, 'indoor');
  assert.ok(report.conflictSummary.includes('250'));
  assert.ok(report.sharedInterests.includes('coffee') || report.sharedInterests.includes('bowling'));
});

test('MVP Scenario 6: Honest limitation explanation returned when strict filters leave zero verified matches', () => {
  const candidates = [
    makeCandidateCard({
      suggestionKey: 'closed-1',
      exactVenue: 'Closed Spot',
      openNow: false,
    }),
    makeCandidateCard({
      suggestionKey: 'pricey-1',
      exactVenue: 'Pricey Diner',
      category: 'Food',
      estimatedBudget: 900,
      openNow: true,
    }),
  ];

  const res = enforceConstraintsAndRank(candidates, {
    budgetMax: 150,
    durationMaxMinutes: 60,
    radiusKm: 5,
    excludedCategories: ['restaurant'],
    indoorOutdoor: 'any',
    groupSize: 4,
  });

  assert.equal(res.cards.length, 0);
  assert.ok(res.limitationNotice && res.limitationNotice.length > 20);
});

test('Socialise Negotiator swaps only the objected part while preserving the rest of the plan', () => {
  const baseCard = makeCandidateCard({
    title: 'Bowling + Gelato Night',
    exactVenue: 'Smaaash Lanes',
    category: 'Sports',
    comboPartA: 'Best-of-3 Bowling Bracket at Smaaash Lanes',
    comboPartB: 'Followed by Midnight Gelato Walk at Milano',
    detailedItinerary: [
      { time: '7:00 PM', stepTitle: 'Bowling at Smaaash', stepDescription: 'Play 2 games' },
      { time: '8:00 PM', stepTitle: 'Gelato at Milano', stepDescription: 'Grab hazelnut scoops' },
    ],
  });

  const { updatedCard, negotiationSummary } = applyNegotiationSwap(
    baseCard,
    "I don't want bowling",
    { name: 'Dice & Board Game Lounge', category: 'Social', area: 'Indiranagar 100ft Rd' }
  );

  assert.equal(updatedCard.exactVenue, 'Dice & Board Game Lounge');
  assert.equal(updatedCard.comboPartB, 'Followed by Midnight Gelato Walk at Milano');
  assert.equal(updatedCard.detailedItinerary?.[1].stepTitle, 'Gelato at Milano');
  assert.ok(negotiationSummary.includes('Dice & Board Game Lounge'));
});

test('Guided regeneration modifiers adjust constraints deterministically', () => {
  const base = {
    budgetMax: 400,
    radiusKm: 10,
    durationMinutes: 120,
    excludedCategories: [] as string[],
    experienceFormat: 'curated' as const,
    excludeTitles: ['Old Spot'],
  };
  const cheaper = applyRegenerateRefinement(base, ['Spot A'], 'less_expensive');
  assert.ok(cheaper.budgetMax < 400);
  assert.ok(cheaper.excludeTitles.includes('Spot A'));

  const noRest = applyRegenerateRefinement(base, ['Spot A'], 'no_restaurants');
  assert.ok(noRest.excludedCategories.includes('restaurant'));

  const closer = applyRegenerateRefinement(base, ['Spot A'], 'closer_to_us');
  assert.equal(closer.radiusKm, 5);
});
