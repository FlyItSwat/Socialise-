import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPersonalizedComboCards, classifyVenueKind } from './comboEngine.ts';
import { dedupePeopleList, dedupeVenues } from './dedupe.ts';

const SAMPLE_SPOTS = [
  { name: 'Thane Cafe', category: 'Cafes', area: 'Panchpakhadi, Thane', lat: 19.205, lng: 72.971, distanceKm: 0.6 },
  { name: 'mental hospital park', category: 'Outdoors & Travel', area: 'Thane', lat: 19.181, lng: 72.968, distanceKm: 1.6 },
  { name: 'Korum Mall Arcade & Bowling', category: 'Sports', area: 'Samata Nagar, Thane', lat: 19.203, lng: 72.965, distanceKm: 1.1 },
  { name: "Jogger's Park", category: 'Outdoors & Travel', area: 'Jambli Naka, Thane', lat: 19.198, lng: 72.985, distanceKm: 2.0 },
  { name: 'De Crepes Bistro', category: 'Food', area: 'Naupada, Thane', lat: 19.192, lng: 72.974, distanceKm: 1.3 },
  { name: 'Thane Cafe', category: 'Cafes', area: 'Panchpakhadi, Thane', lat: 19.205, lng: 72.971, distanceKm: 0.6 },
];

test('dedupeVenues removes unappealing OSM hospitals, bare generic words, locality names, and duplicate venues', () => {
  const cleaned = dedupeVenues(
    [
      ...SAMPLE_SPOTS,
      { name: 'park', category: 'Outdoors & Travel' },
      { name: 'Panchpakhadi', category: 'Social' },
      { name: 'Chandanwadi, Thane', category: 'Social' },
      { name: 'Thane', category: 'Social' },
      { name: '2614', category: 'Food' },
      { name: '1311 Restaurant', category: 'Food' },
      { name: 'Cafe Coffee Day', category: 'Cafes', lat: 19.1688, lng: 72.96 },
      { name: 'ccd', category: 'Cafes', lat: 19.1689, lng: 72.9601 },
    ],
    'Panchpakhadi',
    'Thane'
  );

  assert.equal(cleaned.some((s) => /mental hospital/i.test(s.name)), false);
  assert.equal(cleaned.some((s) => s.name === '2614' || s.name === '1311 Restaurant'), false);
  assert.equal(cleaned.some((s) => s.name.toLowerCase() === 'park'), false);
  assert.equal(cleaned.some((s) => s.name.toLowerCase() === 'panchpakhadi'), false);
  assert.equal(cleaned.some((s) => s.name === 'Chandanwadi, Thane'), false);
  assert.equal(cleaned.some((s) => s.name === 'Thane'), false);
  const ccdCount = cleaned.filter((s) => /coffee day|ccd/i.test(s.name)).length;
  assert.equal(ccdCount, 1);
  const thaneCafeCount = cleaned.filter((s) => s.name === 'Thane Cafe').length;
  assert.equal(thaneCafeCount, 1);
});

test('dedupePeopleList removes duplicate Rhea & Shaunak variants even when mononym has isFriend/isDemo false', () => {
  const deduped = dedupePeopleList([
    { id: 1, name: 'Rhea Sen', username: 'rhea_s', connectionStatus: 'connected' },
    { id: 2, name: 'Rhea Sen', username: 'rhea_sen_2', connectionStatus: 'none' },
    { id: 3, name: 'Shaunak', username: 'shaunak_real', isFriend: true, isDemo: false, avatarUrl: 'x' },
    { id: 4, name: 'SHAUNAK ROHAN PADHYE', username: 'shaunak_rp', connectionStatus: 'none' },
    { id: 5, name: 'Shaunak Padhye (Founder)', username: 'shaunak_founder', connectionStatus: 'none' },
    { id: 6, name: 'Shaunak Rohan Padhye', username: 'shaunak_p', isFriend: true, isDemo: true, avatarUrl: 'y' },
    { id: 7, name: 'Ananya Sharma', username: 'ananya_s', connectionStatus: 'connected' },
    { id: 8, name: 'Ananya Verma', username: 'ananya_v', connectionStatus: 'none' },
  ]);

  assert.equal(deduped.filter((u) => u.name.toLowerCase().includes('rhea')).length, 1);
  assert.equal(deduped.filter((u) => u.name.toLowerCase().includes('shaunak')).length, 1);
  assert.equal(deduped.find((u) => u.name.toLowerCase().includes('shaunak'))?.name, 'Shaunak Rohan Padhye');
  // Distinct Ananyas must both stay!
  assert.equal(deduped.filter((u) => u.name.toLowerCase().includes('ananya')).length, 2);
});

test('parks are never paired with Street Tasting Crawl', () => {
  const parkOnlySpots = [
    { name: "Jogger's Park", category: 'Outdoors & Travel', area: 'Thane', lat: 19.198, lng: 72.985 },
    { name: 'Upvan Lake Promenade', category: 'Outdoors & Travel', area: 'Thane', lat: 19.222, lng: 72.957 },
    { name: 'Botanical Heritage Walk', category: 'Social', area: 'Thane', lat: 19.205, lng: 72.971 },
  ];
  assert.equal(classifyVenueKind(parkOnlySpots[0]), 'park');

  const cards = buildPersonalizedComboCards({
    userId: 12,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Hungry',
    vibe: 'food_crawl',
    liveSpots: parkOnlySpots,
  });

  for (const card of cards) {
    assert.equal(/tasting crawl/i.test(card.comboPartA || ''), false);
  }
});

test('cultural landmarks classify as culture even with Social category and never get Best-of-3 Rivalry', () => {
  const landmark = { name: 'Kopineshwar Mandir, Thane', category: 'Social', area: 'Thane' };
  assert.equal(classifyVenueKind(landmark), 'culture');
  const cards = buildPersonalizedComboCards({
    userId: 5,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Competitive',
    liveSpots: [landmark],
  });
  assert.equal(/best-of-3 rivalry/i.test(cards[0].comboPartA || ''), false);
});

test('Hungry mood prioritizes food & cafe venues over parks', () => {
  const cards = buildPersonalizedComboCards({
    userId: 7,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Hungry',
    budgetMax: 300,
    liveSpots: SAMPLE_SPOTS,
  });

  assert.equal(cards.length, 3);
  assert.ok(['De Crepes Bistro', 'Thane Cafe'].includes(cards[0].exactVenue || ''));
  assert.notEqual(cards[0].exactVenue, cards[1].exactVenue);
  assert.ok(cards.every((c) => Boolean(c.backupVenue?.name)));
  assert.deepEqual(cards.map((c) => c.cardRole), ['best_fit', 'budget_friendly', 'unexpected_pick']);
});

test('Different user personalities receive meaningfully differentiated recommendations', () => {
  const competitiveFoodie = buildPersonalizedComboCards({
    userId: 101,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Competitive',
    interests: ['gaming', 'sports', 'street food'],
    competitiveVsRelaxed: 'competitive',
    socialEnergy: 'extroverted',
    liveSpots: SAMPLE_SPOTS,
  });

  const relaxedArtist = buildPersonalizedComboCards({
    userId: 202,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'just_me',
    mood: 'Adventurous',
    interests: ['photography', 'books', 'sunset'],
    competitiveVsRelaxed: 'relaxed',
    socialEnergy: 'introverted',
    liveSpots: SAMPLE_SPOTS,
  });

  assert.notEqual(competitiveFoodie[0].exactVenue, relaxedArtist[0].exactVenue);
  assert.notEqual(competitiveFoodie[0].whyItFits, relaxedArtist[0].whyItFits);
});

test('Sequential refreshes with excludeTitles and variationSeed return genuinely fresh venues without repeating', () => {
  const expandedSpots = [
    ...SAMPLE_SPOTS,
    { name: 'Upvan Lakefront', category: 'Outdoors & Travel', area: 'Pokhran Rd, Thane', lat: 19.222, lng: 72.957, distanceKm: 2.3 },
    { name: 'Viviana Arcade Studio', category: 'Sports', area: 'Eastern Express Hwy, Thane', lat: 19.208, lng: 72.972, distanceKm: 1.8 },
    { name: 'Blue Tokai Roastery', category: 'Cafes', area: 'Hiranandani Meadows, Thane', lat: 19.227, lng: 72.976, distanceKm: 2.7 },
    { name: 'Mamledar Misal House', category: 'Food', area: 'Station Rd, Thane', lat: 19.188, lng: 72.976, distanceKm: 1.5 },
  ];

  const batch1 = buildPersonalizedComboCards({
    userId: 12,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Hungry',
    liveSpots: expandedSpots,
    variationSeed: 0,
    excludeTitles: [],
  });

  const shownAfter1 = batch1.map((c) => c.exactVenue || c.title);
  const batch2 = buildPersonalizedComboCards({
    userId: 12,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Hungry',
    liveSpots: expandedSpots,
    variationSeed: 1,
    excludeTitles: shownAfter1,
  });

  const batch2Venues = batch2.map((c) => c.exactVenue || c.title);
  for (const v of batch2Venues) {
    assert.equal(shownAfter1.includes(v), false, `Expected fresh spot, but "${v}" repeated from batch 1`);
  }

  // Verify graceful wrap-around when small pool is completely exhausted
  const batchExhausted = buildPersonalizedComboCards({
    userId: 12,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Hungry',
    liveSpots: expandedSpots.slice(0, 4),
    variationSeed: 2,
    excludeTitles: expandedSpots.map((s) => s.name),
  });
  assert.ok(batchExhausted.length >= 2);
});

test('Multi-member moods, loved/rejected feedback, radius, photos & name-based Google Maps links apply cleanly', () => {
  const spotsWithMetadata = [
    {
      name: 'Far Outpost Bistro',
      category: 'Food',
      area: 'Ghodbunder Rd, Thane',
      lat: 19.29,
      lng: 72.99,
      distanceKm: 18,
      rating: 4.1,
      openNow: true,
    },
    {
      name: 'Disliked Roast House',
      category: 'Cafes',
      area: 'Thane West',
      lat: 19.206,
      lng: 72.97,
      distanceKm: 0.9,
      rating: 4.0,
    },
    {
      name: 'Loved Chai Courtyard',
      category: 'Cafes',
      area: 'Panchpakhadi, Thane',
      lat: 19.205,
      lng: 72.971,
      distanceKm: 0.5,
      imageUrl: 'https://example.com/chai.jpg',
      rating: 4.8,
      openNow: true,
    },
    {
      name: 'Rivalry Bowl Arena',
      category: 'Sports',
      area: 'Vartak Nagar, Thane',
      lat: 19.21,
      lng: 72.96,
      distanceKm: 1.4,
      rating: 4.6,
      openNow: true,
    },
    {
      name: 'Upvan Evening Walk',
      category: 'Outdoors & Travel',
      area: 'Pokhran Rd 2, Thane',
      lat: 19.222,
      lng: 72.957,
      distanceKm: 2.1,
      rating: 4.5,
    },
  ];

  const cards = buildPersonalizedComboCards({
    userId: 15,
    locality: 'Panchpakhadi',
    city: 'Thane',
    mode: 'with_people',
    mood: 'Chill',
    companionMoods: ['Hungry', 'Chill'],
    radiusKm: 5,
    lovedTitles: ['Loved Chai Courtyard'],
    rejectedTitles: ['Disliked Roast House'],
    liveSpots: spotsWithMetadata,
  });

  assert.equal(cards.length, 3);
  assert.equal(cards.some((c) => c.exactVenue === 'Disliked Roast House'), false);
  assert.equal(cards[0].exactVenue, 'Loved Chai Courtyard');
  assert.equal(cards[0].imageUrl, 'https://example.com/chai.jpg');
  assert.equal(cards[0].venueRating, 4.8);
  assert.equal(cards[0].openNow, true);
  assert.ok(cards.every((c) => !/query=[-+]?\d+\.\d+,[-+]?\d+\.\d+/i.test(c.googleMapsUri || '')));
});

test('Every card includes rich placeOverview, Anti-Plan inverts usual spots, Local Secrets avoids malls/chains, and Surprise Mode builds progressive clues', () => {
  const spotsPool = [
    { name: 'Starbucks Bandra', category: 'Cafes', area: 'Bandra, Mumbai', lat: 19.06, lng: 72.83, distanceKm: 0.7 },
    { name: 'Indie Zine & Record Store', category: 'Social', area: 'Chapel Rd, Bandra', lat: 19.055, lng: 72.828, distanceKm: 1.1 },
    { name: 'Smash Bowling Arena', category: 'Sports', area: 'Lower Parel, Mumbai', lat: 19.00, lng: 72.83, distanceKm: 3.1 },
    { name: 'Ranwar Heritage Lane', category: 'Outdoors & Travel', area: 'Bandra, Mumbai', lat: 19.056, lng: 72.831, distanceKm: 0.9 },
    { name: 'Street Chaat Cart', category: 'Food', area: 'Pali Naka, Bandra', lat: 19.062, lng: 72.832, distanceKm: 0.8 },
  ];

  // Morning slot should never repeat photo scavenger + sunset chai
  const morningCards = buildPersonalizedComboCards({
    userId: 33,
    locality: 'Bandra',
    city: 'Mumbai',
    originLat: 19.059,
    originLng: 72.829,
    mode: 'with_people',
    mood: 'Bored',
    scheduleMode: 'now',
    localHour: 9,
    localMinute: 0,
    liveSpots: spotsPool,
  });
  assert.ok(morningCards.every((c) => Boolean(c.placeOverview && c.placeOverview.length > 35)));
  assert.equal(morningCards.some((c) => /sunset chai/i.test(c.title)), false);

  // Anti-Plan with cafe-heavy past routine picks non-cafe first
  const antiPlanCards = buildPersonalizedComboCards({
    userId: 33,
    locality: 'Bandra',
    city: 'Mumbai',
    mode: 'with_people',
    mood: 'Hungry',
    experienceLens: 'anti_plan',
    interests: ['coffee', 'cafes'],
    foodPreferences: ['cafes'],
    pastActivities: ['Corner Cafe Catchup'],
    lovedTitles: ['Starbucks Bandra'],
    liveSpots: spotsPool,
  });
  assert.equal(antiPlanCards[0].experienceLens, 'anti_plan');
  assert.notEqual(antiPlanCards[0].exactVenue, 'Starbucks Bandra');

  // Local Secrets penalizes chains like Starbucks Bandra
  const secretsCards = buildPersonalizedComboCards({
    userId: 33,
    locality: 'Bandra',
    city: 'Mumbai',
    mode: 'with_people',
    mood: 'Adventurous',
    experienceLens: 'local_secrets',
    liveSpots: spotsPool,
  });
  assert.notEqual(secretsCards[0].exactVenue, 'Starbucks Bandra');

  // Surprise Mode includes directionHint & encoreTwist + craving tailors whatToOrder
  const surpriseCards = buildPersonalizedComboCards({
    userId: 33,
    locality: 'Bandra',
    city: 'Mumbai',
    originLat: 19.059,
    originLng: 72.829,
    mode: 'with_people',
    mood: 'Hungry',
    craving: 'street_food',
    experienceLens: 'surprise',
    liveSpots: spotsPool,
  });
  assert.equal(surpriseCards[0].experienceLens, 'surprise');
  assert.ok(surpriseCards[0].surpriseClues?.directionHint.includes('Head'));
  assert.ok(surpriseCards[0].surpriseClues?.encoreTwist.length);
  assert.ok(/chaat|street/i.test(surpriseCards[0].whatToOrder || ''));
});

test('Cards adapt distinctly based on whether the user is alone, with friends, or seeking to meet new people', () => {
  const spotsPool = [
    { name: 'Kala Ghoda Cafe', category: 'Cafes', area: 'Fort, Mumbai', lat: 18.929, lng: 72.833, distanceKm: 0.5 },
    { name: 'Social Colaba', category: 'Food', area: 'Colaba, Mumbai', lat: 18.921, lng: 72.832, distanceKm: 0.8 },
  ];

  // 1. User is Alone (just_me)
  const soloCards = buildPersonalizedComboCards({
    userId: 101,
    userName: 'Shaunak',
    locality: 'Fort',
    city: 'Mumbai',
    mode: 'just_me',
    mood: 'Social',
    liveSpots: spotsPool,
  });
  assert.ok(soloCards.length > 0);
  assert.ok(/solo/i.test(soloCards[0].idealGroupSize || ''));
  assert.ok(/solo/i.test(soloCards[0].whatToDo || ''));
  assert.ok(/solo/i.test(soloCards[0].sideQuestChallenge?.title || ''));
  assert.equal(soloCards[0].costBreakdown?.groupTotal, soloCards[0].costBreakdown?.perPerson);

  // 2. User is With Friends (with_people)
  const squadCards = buildPersonalizedComboCards({
    userId: 101,
    userName: 'Shaunak',
    locality: 'Fort',
    city: 'Mumbai',
    mode: 'with_people',
    companionNames: ['Rhea', 'Kabir'],
    mood: 'Social',
    liveSpots: spotsPool,
  });
  assert.ok(squadCards.length > 0);
  assert.ok(/people|friends|crew/i.test(squadCards[0].idealGroupSize || ''));
  assert.ok(/squad/i.test(squadCards[0].whatToDo || ''));
  assert.ok((squadCards[0].costBreakdown?.groupTotal ?? 0) >= (squadCards[0].costBreakdown?.perPerson ?? 0) * 2);

  // 3. User is Seeking to Meet New People (meet_people)
  const meetCards = buildPersonalizedComboCards({
    userId: 101,
    userName: 'Shaunak',
    locality: 'Fort',
    city: 'Mumbai',
    mode: 'meet_people',
    mood: 'Social',
    liveSpots: spotsPool,
  });
  assert.ok(meetCards.length > 0);
  assert.ok(/open|mixer|group/i.test(meetCards[0].idealGroupSize || ''));
  assert.ok(/mixer|locals/i.test(meetCards[0].whatToDo || ''));
  assert.ok(/communal|connector|icebreaker/i.test(meetCards[0].sideQuestChallenge?.title || ''));
  assert.ok(Array.isArray(soloCards[0].actionPointers) && soloCards[0].actionPointers.length >= 3);
  assert.ok(soloCards[0].actionPointers.every((pt) => pt.length > 5 && pt.length <= 140));
  assert.ok(Array.isArray(squadCards[0].actionPointers) && squadCards[0].actionPointers.length >= 3);
});

test('Variation seeds alter wording freshness and keep actionPointers direct, concise, and location-specific', () => {
  const spotsPool = [
    { name: 'Third Wave Coffee', category: 'Cafes', area: '100ft Rd, Indiranagar, Bengaluru', lat: 12.978, lng: 77.64, distanceKm: 0.4 },
    { name: 'Corner House Ice Cream', category: 'Food', area: '12th Main, Indiranagar, Bengaluru', lat: 12.974, lng: 77.641, distanceKm: 0.7 },
    { name: 'Toit Brewpub', category: 'Food', area: '100ft Rd, Indiranagar, Bengaluru', lat: 12.979, lng: 77.64, distanceKm: 0.5 },
  ];

  const batchA = buildPersonalizedComboCards({
    userId: 44,
    locality: 'Indiranagar',
    city: 'Bengaluru',
    mode: 'with_people',
    mood: 'Social',
    liveSpots: spotsPool,
    variationSeed: 0,
  });

  const batchB = buildPersonalizedComboCards({
    userId: 44,
    locality: 'Indiranagar',
    city: 'Bengaluru',
    mode: 'with_people',
    mood: 'Social',
    liveSpots: spotsPool,
    variationSeed: 3,
  });

  assert.ok(batchA[0].actionPointers?.some((p) => p.includes('100ft Rd') || p.includes('Indiranagar')));
  assert.ok((batchA[0].whatMakesItDifferent || '').length <= 120);
  assert.notEqual(
    JSON.stringify(batchA[0].actionPointers),
    JSON.stringify(batchB[0].actionPointers),
    'Action pointers wording should vary across variationSeed shuffles'
  );
  assert.notEqual(
    batchA[0].whatMakesItDifferent,
    batchB[0].whatMakesItDifferent,
    'whatMakesItDifferent wording should vary across variationSeed shuffles'
  );
});
