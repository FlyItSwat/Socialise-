import type {
  AdaptiveRecommendationCard,
  ExperienceFormat,
  HomeEntryMode,
} from '../types.ts';
import { dedupeVenues } from './dedupe.ts';
import { GAME_CATALOG, type PartyGameId } from './partyGames.ts';
import {
  buildStepTimestamp,
  computeScheduleWindow,
  type ScheduleMode,
} from './scheduleExperience.ts';
import { enforceConstraintsAndRank, matchesExclusion } from './planningEngine.ts';

export interface LiveSpotSeed {
  name: string;
  category?: string;
  area?: string;
  lat?: number;
  lng?: number;
  distanceKm?: number;
  sourceLabel?: string;
  imageUrl?: string | null;
  rating?: number | null;
  openNow?: boolean | null;
}

export type VenueKind = 'cafe' | 'food' | 'park' | 'play_mall' | 'culture';
export type ExperienceLens = 'curated' | 'anti_plan' | 'local_secrets' | 'surprise';

export interface PersonalizedComboInput {
  userId: number;
  userName?: string;
  locality: string;
  city: string;
  originLat?: number;
  originLng?: number;
  mode: HomeEntryMode;
  mood?: string;
  vibe?: string;
  craving?: string;
  experienceLens?: ExperienceLens;
  experienceFormat?: ExperienceFormat;
  unexpectedOnly?: boolean;
  scheduleMode?: ScheduleMode;
  localHour?: number;
  localMinute?: number;
  durationMinutes?: number;
  radiusKm?: number;
  interests?: string[];
  foodPreferences?: string[];
  personalityTraits?: string[];
  socialEnergy?: 'introverted' | 'balanced' | 'extroverted';
  competitiveVsRelaxed?: 'competitive' | 'balanced' | 'relaxed';
  spontaneousVsPlanned?: 'spontaneous' | 'balanced' | 'planned';
  budgetMax?: number;
  companionNames?: string[];
  companionMoods?: string[];
  companionTraitsSummary?: string;
  lovedTitles?: string[];
  rejectedTitles?: string[];
  excludedCategories?: string[];
  pastActivities?: string[];
  promptText?: string;
  isRainy?: boolean;
  timeSlot?: 'morning' | 'afternoon' | 'evening' | 'night';
  liveSpots?: LiveSpotSeed[];
  partnerPerkHint?: string;
  seedOffset?: number;
  variationSeed?: number;
  excludeTitles?: string[];
}

interface ComboBlueprint {
  id: string;
  compatibleKinds: VenueKind[];
  interestMatches: string[];
  moodMatches: string[];
  idealSlots: Array<'morning' | 'afternoon' | 'evening' | 'night'>;
  suggestedGameId: PartyGameId;
  partA: (spotA: string, area: string, partnerTag: string, slot: string) => string;
  partB: (spotB: string, crewLabel: string, slot: string) => string;
  titleTemplate: (spotA: string, locality: string, slot: string) => string;
  descriptionTemplate: (spotA: string, spotB: string, area: string, crewLabel: string, slot: string) => string;
  category: string;
  durationMinutes: number;
  budgetRatio: number;
  indoorFriendly: boolean;
  tags: string[];
  orderLine: (foodPrefs: string[], craving?: string) => string;
  insiderTip: (area: string, slot: string) => string;
  transitTip: (area: string) => string;
  idealSize: (mode: HomeEntryMode) => string;
}

export function classifyVenueKind(spot: Pick<LiveSpotSeed, 'name' | 'category'>): VenueKind {
  const nameOnly = (spot.name || '').toLowerCase();
  const combined = `${nameOnly} ${(spot.category || '').toLowerCase()}`;
  if (
    /\b(cafe|coffee|espresso|roastery|roasters|bakery|bakehouse|tea|chai|gelato|ice cream|waffle|dessert|patisserie|crepe|crepes|bistro|starbucks|blue tokai|third wave|ccd)\b/.test(
      combined
    )
  ) {
    return 'cafe';
  }
  if (
    /\b(museum|gallery|fort|mandir|temple|church|mosque|gurudwara|shrine|heritage|bookshop|bookstore|library|planetarium)\b/.test(
      nameOnly
    )
  ) {
    return 'culture';
  }
  if (
    /\b(restaurant|kitchen|diner|food|grill|pizza|burger|biryani|chaat|taco|dhaba|restro|barbeque|eatery|momos|shawarma|thali|tandoor|misal|vada|bhel|kulfi|dining|hotel)\b/.test(
      combined
    )
  ) {
    return 'food';
  }
  if (
    /\b(arcade|bowl|bowling|turf|arena|court|sports|mall|cinema|pvr|inox|cinepolis|game|timezone|smash|trampoline|kart|pool|snooker|lounge|club|plex)\b/.test(
      combined
    )
  ) {
    return 'play_mall';
  }
  if (
    /\b(park|garden|lake|talao|talav|promenade|walk|trail|hill|viewpoint|chowpatty|beach|creek|ghat|botanical|jogger|outdoors)\b/.test(
      combined
    )
  ) {
    return 'park';
  }
  if (/\b(art|studio|cultural|plaza|square|bazaar|market)\b/.test(nameOnly)) {
    return 'culture';
  }
  const cat = (spot.category || '').toLowerCase();
  if (cat.includes('cafe')) return 'cafe';
  if (cat.includes('food')) return 'food';
  if (cat.includes('sport') || cat.includes('gam')) return 'play_mall';
  if (cat.includes('outdoor')) return 'park';
  return 'culture';
}

function isMainstreamChainSpot(spotName: string): boolean {
  return /\b(starbucks|mcdonald|kfc|domino|burger king|pizza hut|subway|ccd|cafe coffee day|pvr|inox|cinepolis|viviana mall|korum mall|reliance|dmart)\b/i.test(
    spotName
  );
}

function pickVariant<T>(items: T[], seed: number): T {
  return items[Math.abs(seed) % items.length];
}

function extractShortPocket(realAddr: string, locality: string): string {
  const cleaned = realAddr
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length > 0 && s.toLowerCase() !== 'india');
  if (cleaned.length >= 2 && cleaned[0].toLowerCase() !== locality.toLowerCase()) {
    return `${cleaned[0]}, ${locality}`;
  }
  return cleaned[0] || locality;
}

const COMBO_BLUEPRINTS: ComboBlueprint[] = [
  {
    id: 'tasting_blitz',
    compatibleKinds: ['food', 'cafe'],
    interestMatches: ['food', 'coffee', 'chai', 'street food', 'cooking', 'desserts'],
    moodMatches: ['hungry', 'social', 'spontaneous'],
    idealSlots: ['afternoon', 'evening', 'night'],
    suggestedGameId: 'rapid_fire',
    partA: (spotA, area, _pt, slot) =>
      slot === 'night' ? `Late plates at ${spotA}` : `Surprise plate pick at ${spotA} (${area})`,
    partB: (spotB, crew) => `Sweet finish at ${spotB} (${crew})`,
    titleTemplate: (spotA, _loc, slot) =>
      slot === 'night' ? `${spotA} Night Bite Run` : `${spotA} Blind Bite Loop`,
    descriptionTemplate: (spotA, spotB, area, crew, slot) =>
      slot === 'night'
        ? `Skip usual dinner—hit ${spotA} (${area}) for spicy comfort plates, then cool down near ${spotB} with ${crew}.`
        : `Meet at ${spotA} in ${area}, pick unfamiliar dishes for the table, and finish with dessert near ${spotB}.`,
    category: 'Food',
    durationMinutes: 90,
    budgetRatio: 0.7,
    indoorFriendly: true,
    tags: ['this-plus-that', 'local-eats', 'hungry-pick'],
    orderLine: (prefs, craving) => {
      const c = (craving || '').toLowerCase();
      if (c.includes('street') || prefs.includes('street_food') || prefs.includes('chaat')) {
        return 'House spicy chaat + lime soda + smoky tandoor plate';
      }
      if (c.includes('asian') || c.includes('bowl')) {
        return 'Hot ramen/wok bowl + crispy dimsum + iced tea';
      }
      if (c.includes('north') || c.includes('dhaba')) {
        return 'Garlic naan + smoky gravy + chilled salted chaas';
      }
      if (c.includes('dessert')) {
        return 'Warm waffle or brownie + house cooler';
      }
      if (c.includes('cafe') || c.includes('bakery')) {
        return 'Flaky croissant + iced pour-over';
      }
      return 'Split 1 chef special + 1 house starter';
    },
    insiderTip: (area) => `Ask counter staff for regulars' off-menu pick in ${area}.`,
    transitTip: (area) => `Quick walk or auto hop inside ${area}.`,
    idealSize: (mode) =>
      mode === 'just_me' ? 'Solo counter seat' : mode === 'meet_people' ? 'Open table' : '2-5 people',
  },
  {
    id: 'cafe_curiosity',
    compatibleKinds: ['cafe', 'food', 'culture'],
    interestMatches: ['coffee', 'books', 'design', 'movies', 'indie', 'cafes', 'deep talks', 'music'],
    moodMatches: ['bored', 'social', 'chill', 'curious', 'lazy'],
    idealSlots: ['morning', 'afternoon', 'evening'],
    suggestedGameId: 'most_likely_to',
    partA: (spotA, area, _pt, slot) =>
      slot === 'morning' ? `Morning bakes & coffee at ${spotA}` : `Track swap & brews at ${spotA} (${area})`,
    partB: (spotB, crew) => `Stroll past ${spotB} (${crew})`,
    titleTemplate: (spotA, _loc, slot) =>
      slot === 'morning' ? `${spotA} Slow Brew` : `${spotA} Brew & Walk`,
    descriptionTemplate: (spotA, spotB, area, crew, slot) =>
      slot === 'morning'
        ? `Grab fresh bakes at ${spotA} (${area}), lock phones away 20m, then stroll toward ${spotB}.`
        : `Take a corner table at ${spotA} in ${area}—swap mystery songs with ${crew}, then walk past ${spotB}.`,
    category: 'Cafes',
    durationMinutes: 85,
    budgetRatio: 0.6,
    indoorFriendly: true,
    tags: ['zero-awkward-silence', 'rainproof', 'cafe-pick'],
    orderLine: (prefs, craving) => {
      const c = (craving || '').toLowerCase();
      if (c.includes('dessert') || prefs.includes('desserts')) {
        return 'Burnt Basque cheesecake + cappuccino';
      }
      if (c.includes('street') || c.includes('chaat')) {
        return 'Bun maska + hot ginger chai';
      }
      return 'Iced Vietnamese brew or matcha + warm toastie';
    },
    insiderTip: () => 'Phones face-down for the first 25 minutes.',
    transitTip: (area) => `Easy walk inside ${area}.`,
    idealSize: (mode) =>
      mode === 'just_me' ? 'Solo window seat' : mode === 'meet_people' ? 'Open communal bench' : '2-4 people',
  },
  {
    id: 'sunrise_breeze_circuit',
    compatibleKinds: ['park', 'cafe', 'culture'],
    interestMatches: ['fitness', 'walking', 'nature', 'coffee', 'poetry', 'outdoors'],
    moodMatches: ['adventurous', 'lazy', 'bored', 'chill'],
    idealSlots: ['morning', 'afternoon'],
    suggestedGameId: 'would_you_rather',
    partA: (spotA, area) => `Brisk open-air loop around ${spotA} (${area})`,
    partB: (spotB, crew) => `Buns & iced brew at ${spotB} (${crew})`,
    titleTemplate: (spotA) => `${spotA} Breeze Loop + Coffee`,
    descriptionTemplate: (spotA, spotB, area, _crew) =>
      `Ditch screens for a fast loop around ${spotA} (${area}), then fuel up with bun-maska and coffee near ${spotB}.`,
    category: 'Outdoors & Travel',
    durationMinutes: 85,
    budgetRatio: 0.35,
    indoorFriendly: false,
    tags: ['fresh-air', 'zero-burnout', 'daylight-loop'],
    orderLine: () => 'Cold filter coffee + warm bun maska',
    insiderTip: () => 'Start early while footpaths stay shaded.',
    transitTip: (area) => `Open-air stretch in ${area}—wear sneakers.`,
    idealSize: (mode) =>
      mode === 'just_me' ? 'Solo morning loop' : mode === 'meet_people' ? 'Open walk crew' : '2-5 people',
  },
  {
    id: 'visual_drift_hunt',
    compatibleKinds: ['park', 'culture'],
    interestMatches: ['photography', 'music', 'art', 'sunset', 'design'],
    moodMatches: ['adventurous', 'creative'],
    idealSlots: ['evening'],
    suggestedGameId: 'word_association',
    partA: (spotA, area) => `15m shadow & facade shot at ${spotA} (${area})`,
    partB: (spotB, crew) => `Coolers & photo vote near ${spotB} (${crew})`,
    titleTemplate: (spotA) => `${spotA} 1x Frame Walk`,
    descriptionTemplate: (spotA, spotB, area, crew) =>
      `Walk ${spotA} (${area}) shooting 1x street frames for 20m, then pick a winner over drinks with ${crew} near ${spotB}.`,
    category: 'Outdoors & Travel',
    durationMinutes: 90,
    budgetRatio: 0.35,
    indoorFriendly: false,
    tags: ['visual-quest', 'creative-walk', 'outdoors'],
    orderLine: () => 'Kokum/lemon cooler + street corn',
    insiderTip: () => 'Shoot 1x only—no zoom or filters.',
    transitTip: (area) => `Walkable golden-hour lane in ${area}.`,
    idealSize: (mode) =>
      mode === 'just_me' ? 'Solo photo drift' : mode === 'meet_people' ? 'Open photo walk' : '2-6 people',
  },
  {
    id: 'micro_tournament',
    compatibleKinds: ['play_mall', 'cafe', 'park'],
    interestMatches: ['sports', 'badminton', 'gaming', 'chess', 'board games', 'fitness', 'debate'],
    moodMatches: ['competitive', 'social', 'bored', 'energetic'],
    idealSlots: ['afternoon', 'evening', 'night'],
    suggestedGameId: 'imposter',
    partA: (spotA, area) => `3-round bracket at ${spotA} (${area})`,
    partB: (spotB, crew) => `Post-match shakes at ${spotB} (${crew})`,
    titleTemplate: (spotA) => `${spotA} 3-Round Clash`,
    descriptionTemplate: (spotA, spotB, area, crew) =>
      `Run a fast 3-round bracket at ${spotA} (${area}) with ${crew}—loser covers milkshakes at ${spotB}.`,
    category: 'Sports',
    durationMinutes: 105,
    budgetRatio: 0.75,
    indoorFriendly: true,
    tags: ['competitive', 'friendly-rivalry', 'high-energy'],
    orderLine: () => 'Sharing fries + thick chocolate shake',
    insiderTip: () => 'Pick stakes before Round 1 starts.',
    transitTip: (area) => `Direct entry at ${area}—no gear needed.`,
    idealSize: (mode) =>
      mode === 'just_me' ? 'Solo skill run' : mode === 'meet_people' ? 'Open pickup' : '3-8 people',
  },
  {
    id: 'mystery_trail',
    compatibleKinds: ['culture', 'park', 'play_mall', 'food'],
    interestMatches: ['travel', 'street food', 'music', 'spontaneous', 'cinema', 'comedy', 'history'],
    moodMatches: ['adventurous', 'bored', 'hungry', 'spontaneous'],
    idealSlots: ['morning', 'afternoon', 'evening', 'night'],
    suggestedGameId: 'two_truths',
    partA: (spotA, area) => `Side-lane shopkeeper clue at ${spotA} (${area})`,
    partB: (spotB, crew) => `Local snack verdict near ${spotB} (${crew})`,
    titleTemplate: (spotA) => `${spotA} Side-Lane Trail`,
    descriptionTemplate: (spotA, spotB, area, crew) =>
      `Start at ${spotA} (${area}), take one unfamiliar lane, ask a local for their #1 stall, and follow it to ${spotB} with ${crew}.`,
    category: 'Social',
    durationMinutes: 100,
    budgetRatio: 0.5,
    indoorFriendly: true,
    tags: ['unexpected', 'mystery-trail', 'local-discovery'],
    orderLine: (_prefs, craving) => {
      const c = (craving || '').toLowerCase();
      if (c.includes('street') || c.includes('chaat')) {
        return 'Street chaat platter + spiced soda';
      }
      return 'Whatever house snack the local counter swears by';
    },
    insiderTip: () => 'Turn off main road right-right-left to ditch autopilot.',
    transitTip: (area) => `Walkable once you reach ${area}.`,
    idealSize: (mode) =>
      mode === 'just_me' ? 'Solo trail' : mode === 'meet_people' ? 'Open walk crew' : '2-5 people',
  },
  {
    id: 'anti_routine_shakeup',
    compatibleKinds: ['culture', 'play_mall', 'park', 'cafe', 'food'],
    interestMatches: ['art', 'board games', 'comedy', 'spontaneous', 'outdoors'],
    moodMatches: ['bored', 'lazy', 'adventurous', 'social'],
    idealSlots: ['morning', 'afternoon', 'evening', 'night'],
    suggestedGameId: 'group_dilemmas',
    partA: (spotA, area) => `No-default shakeup at ${spotA} (${area})`,
    partB: (spotB, crew) => `Detour wrap near ${spotB} (${crew})`,
    titleTemplate: (spotA) => `${spotA} Anti-Autopilot`,
    descriptionTemplate: (spotA, spotB, area, _crew) =>
      `Meet at ${spotA} (${area}), ban your usual orders & topics, try one wild pick, then walk past ${spotB}.`,
    category: 'Social',
    durationMinutes: 95,
    budgetRatio: 0.45,
    indoorFriendly: true,
    tags: ['anti-plan', 'pattern-breaker', 'unexpected'],
    orderLine: (_prefs, craving) => {
      const c = (craving || '').toLowerCase();
      if (c.includes('street') || c.includes('chaat')) {
        return 'Unfamiliar street snack + masala soda';
      }
      return 'One menu item nobody here has tried';
    },
    insiderTip: () => 'Zero work/deadline talk for the first 25 minutes.',
    transitTip: (area) => `Easy commute into ${area}.`,
    idealSize: (mode) =>
      mode === 'just_me' ? 'Solo reset' : mode === 'meet_people' ? 'Open mixer' : '2-6 people',
  },
];

function computeDeterministicHash(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function getDefaultSpotNames(locality: string, city: string, seed: number): LiveSpotSeed[] {
  const area = locality || city || 'City Center';
  const pools: LiveSpotSeed[][] = [
    [
      { name: `${area} Corner Roasters`, category: 'Cafes', area: `${area}, ${city}` },
      { name: `${area} Street Kitchen`, category: 'Food', area: `${area}, ${city}` },
      { name: `${area} Lake Promenade`, category: 'Outdoors & Travel', area: `${area}, ${city}` },
      { name: `${area} Arcade & Bowl Hub`, category: 'Sports', area: `${area}, ${city}` },
    ],
    [
      { name: `${area} Artisanal Bakehouse`, category: 'Cafes', area: `${area}, ${city}` },
      { name: `${area} Chaat & Grill Lane`, category: 'Food', area: `${area}, ${city}` },
      { name: `${area} Central Plaza`, category: 'Social', area: `${area}, ${city}` },
      { name: `${area} Botanical Walk`, category: 'Outdoors & Travel', area: `${area}, ${city}` },
    ],
    [
      { name: `${area} Bookshop & Espresso Bar`, category: 'Cafes', area: `${area}, ${city}` },
      { name: `${area} Night Food Bazaar`, category: 'Food', area: `${area}, ${city}` },
      { name: `${area} Courtyard Turf & Games`, category: 'Sports', area: `${area}, ${city}` },
      { name: `${area} Old Heritage Crossing`, category: 'Social', area: `${area}, ${city}` },
    ],
    [
      { name: `${area} Courtyard Gelato & Brew`, category: 'Cafes', area: `${area}, ${city}` },
      { name: `${area} Spice & Skewer Lane`, category: 'Food', area: `${area}, ${city}` },
      { name: `${area} Open Amphitheatre & Park`, category: 'Outdoors & Travel', area: `${area}, ${city}` },
      { name: `${area} Tabletop & Vinyl Lounge`, category: 'Sports', area: `${area}, ${city}` },
    ],
  ];
  return pools[Math.abs(seed) % pools.length];
}

function buildPlaceOverviewText(
  spotName: string,
  kind: VenueKind,
  area: string,
  category: string,
  lens: ExperienceLens,
  rating?: number | null
): string {
  const ratingNote =
    typeof rating === 'number' && rating > 0 ? ` (${rating.toFixed(1)}★ rated nearby)` : '';
  if (kind === 'cafe') {
    return `${spotName} is a neighborhood cafe in ${area}${ratingNote} known for relaxed seating, specialty brews, fresh bakes, and unhurried conversation tables without loud rush.`;
  }
  if (kind === 'food') {
    return `${spotName} is a bustling local dining & snack spot in ${area}${ratingNote} where groups gather for bold regional flavors, shareable plates, and lively counter or table energy.`;
  }
  if (kind === 'play_mall') {
    return `${spotName} is an active games & hangout hub in ${area}${ratingNote} built for friendly competition, group challenges, arcade or court rounds, and quick post-game bites.`;
  }
  if (kind === 'park') {
    return `${spotName} is an open-air green space and walking stretch in ${area}${ratingNote} offering breezy shaded paths, skyline or water views, and space to wander, sketch, or talk offline.`;
  }
  if (lens === 'local_secrets') {
    return `${spotName} is a character-rich neighborhood landmark in ${area}${ratingNote} tucked off the standard tourist circuit—packed with indie storefronts, local stories, and unexpected corners.`;
  }
  return `${spotName} is a vibrant cultural and social pocket in ${area}${ratingNote} blending street life, architecture, indie stalls, and easy walking detours for curious groups.`;
}

function computeCompassDirection(
  fromLat?: number,
  fromLng?: number,
  toLat?: number,
  toLng?: number
): string {
  if (
    typeof fromLat !== 'number' ||
    typeof fromLng !== 'number' ||
    typeof toLat !== 'number' ||
    typeof toLng !== 'number'
  ) {
    return 'towards a tucked-away pocket nearby';
  }
  const dLat = toLat - fromLat;
  const dLng = toLng - fromLng;
  if (Math.abs(dLat) < 0.0005 && Math.abs(dLng) < 0.0005) {
    return 'just steps from your current area';
  }
  const angle = (Math.atan2(dLng, dLat) * 180) / Math.PI;
  const normalized = (angle + 360) % 360;
  const dirs = ['North', 'North-East', 'East', 'South-East', 'South', 'South-West', 'West', 'North-West'];
  const idx = Math.round(normalized / 45) % 8;
  return `heading ${dirs[idx]}`;
}

function buildSideQuestForBlueprint(
  bpId: string,
  spotA: string,
  spotB: string,
  perPerson: number,
  locality: string,
  competitiveMode: boolean,
  mode?: HomeEntryMode
): NonNullable<AdaptiveRecommendationCard['sideQuestChallenge']> {
  if (mode === 'just_me') {
    if (bpId === 'tasting_blitz') {
      return {
        title: `Solo Sensory Tasting at ${spotA}`,
        description: `Experience ${spotA} at your own pace without crowd distractions.`,
        missions: [
          `Ask the counter team for their personal favorite dish rather than the #1 bestseller`,
          `Keep phone pocketed for 20 minutes to savor every texture and flavor nuance`,
          `Rate the dish and note down one flavor discovery on the walk to ${spotB || locality}`,
        ],
        secretTask: `Sit at the counter or quiet window seat with zero screen checks.`,
      };
    }
    if (bpId === 'cafe_curiosity') {
      return {
        title: `Solo Creative Reset at ${spotA}`,
        description: `Pair warm brew with uninterrupted personal time at ${spotA}.`,
        missions: [
          `Settle into a quiet nook and listen to one favorite album start-to-finish`,
          `Order the barista's recommended pour-over or signature bake`,
          `Note down 1 creative project idea or personal memory before heading out`,
        ],
        secretTask: `Pocket your phone on do-not-disturb for at least 25 minutes.`,
      };
    }
    if (bpId === 'micro_tournament') {
      return {
        title: `Solo Skill Drill at ${spotA}`,
        description: `Set a personal record or try a focused challenge at ${spotA}.`,
        missions: [
          `Attempt a personal best or try one new table machine at ${spotA}`,
          `Maintain complete focus with zero notification checks between rounds`,
          `Reward yourself with a signature beverage near ${spotB || locality}`,
        ],
        secretTask: `Lock in 3 rounds of pure flow state.`,
      };
    }
    return {
      title: `Solo Observation Drift around ${spotA}`,
      description: `Take an unhurried, mindful discovery loop between ${spotA} and ${spotB || locality}.`,
      missions: [
        `Spot 3 unusual vintage signs or architectural details near ${spotA}`,
        `Walk a quiet side lane you have never explored before`,
        `Capture 1 high-resolution analog photo with 1x zoom only`,
      ],
      secretTask: `Spend 15 continuous minutes observing the neighborhood rhythm.`,
    };
  }

  if (mode === 'meet_people') {
    if (bpId === 'tasting_blitz') {
      return {
        title: `Communal Food Discovery at ${spotA}`,
        description: `Break the ice effortlessly over signature flavors at ${spotA}.`,
        missions: [
          `Ask a neighbor or counter staff: "What's the one thing everyone orders here?"`,
          `Grab a seat near the communal counter and share your honest taste reaction`,
          `Trade 1 secret local foodie spot with someone new before leaving for ${spotB || locality}`,
        ],
        secretTask: `Introduce yourself with a warm smile to the staff or barista.`,
      };
    }
    if (bpId === 'cafe_curiosity') {
      return {
        title: `The Open Icebreaker at ${spotA}`,
        description: `Vibrant communal setting at ${spotA} designed for meeting fellow locals.`,
        missions: [
          `Ask someone reading or listening nearby for their top book or playlist recommendation`,
          `Give a genuine compliment to a stranger or barista`,
          `Trade social handles or invite someone to your next weekend hangout`,
        ],
        secretTask: `Start a light conversation without any pressure or awkwardness.`,
      };
    }
    if (bpId === 'micro_tournament') {
      return {
        title: `Open Pickup Match at ${spotA}`,
        description: `Jump into a casual open game or friendly match at ${spotA}.`,
        missions: [
          `Ask to join an open table game or invite an onlooker to play round 2`,
          `Keep the banter friendly and celebrate great shots on both sides`,
          `Grab a victory shake together near ${spotB || locality}`,
        ],
        secretTask: `Learn the names of at least 2 new people you played with.`,
      };
    }
    return {
      title: `Neighborhood Connector Trail near ${spotA}`,
      description: `Explore ${spotA} with an open mindset to meet fellow curious locals.`,
      missions: [
        `Ask a local shopkeeper near ${spotA} for their #1 secret spot in the area`,
        `Chat with someone about what brought them to the neighborhood today`,
        `Share one of your own favorite local gems with someone new`,
      ],
      secretTask: `Make at least one new acquaintance feel genuinely welcome.`,
    };
  }

  if (bpId === 'tasting_blitz') {
    return {
      title: competitiveMode ? `Flavor Blind-Test Challenge at ${spotA}` : `Hidden Menu Mission at ${spotA}`,
      description: `Turn your stop at ${spotA} into an active culinary discovery rather than ordering the default menu item.`,
      missions: [
        `Ask staff at ${spotA} for the boldest local favorite rather than the #1 bestseller`,
        `Split at least 2 unfamiliar items within ${perPerson === 0 ? 'free public tasters' : `₹${perPerson}/person`}`,
        `Rate every bite out of 10 on the walk toward ${spotB || locality}`,
      ],
      secretTask: `Keep phones in pockets until plates hit the table at ${spotA}.`,
    };
  }
  if (bpId === 'visual_drift_hunt' || bpId === 'sunrise_breeze_circuit') {
    return {
      title: `Analog Observation Circuit around ${spotA}`,
      description: `Notice 3 unexpected architectural quirks, hand-painted signs, or light shifts between ${spotA} and ${spotB}.`,
      missions: [
        `Spot one forgotten heritage detail or vintage sign near ${spotA}`,
        `Walk 10 uninterrupted minutes without checking notifications`,
        `Vote on the single best discovery once you reach ${spotB}`,
      ],
      secretTask: 'No digital zoom allowed for any photos taken on this route.',
    };
  }
  if (bpId === 'micro_tournament') {
    return {
      title: `Best-of-3 Showdown at ${spotA}`,
      description: `Skip small talk immediately with a 3-round rivalry anchored at ${spotA}.`,
      missions: [
        `Lock in a 3-round match right when arriving at ${spotA}`,
        `Assign one live scorekeeper with zero phone distractions`,
        `Runner-up picks the post-match drinks stop near ${spotB}`,
      ],
      secretTask: 'Winner gets to name tonight’s hangout memory title.',
    };
  }
  if (bpId === 'cafe_curiosity') {
    return {
      title: `The Blind Curiosity Pick at ${spotA}`,
      description: `Pair coffee or tea at ${spotA} with one surprising story or track recommendation.`,
      missions: [
        `Everyone queues 1 underrated song without revealing who picked it`,
        `Share a 60-second backstory behind your favorite local spot`,
        `Keep total spend strictly under ${perPerson === 0 ? '₹0' : `₹${perPerson}`}`,
      ],
      secretTask: 'Swap 1 hidden neighborhood gem everyone must try next week.',
    };
  }
  if (bpId === 'anti_routine_shakeup') {
    return {
      title: `Zero-Default Rule at ${spotA}`,
      description: `Deliberately break autopilot at ${spotA} by banning every predictable order or topic.`,
      missions: [
        `Let someone else in the group order or pick your first activity at ${spotA}`,
        `Take an unfamiliar lane toward ${spotB}`,
        `Finish with one honest 10/10 review for your next outing`,
      ],
      secretTask: 'No mentioning work, college deadlines, or usual weekend haunts for 30 mins.',
    };
  }
  return {
    title: `Shopkeeper Clue Trail near ${spotA}`,
    description: `Turn an ordinary hour around ${spotA} into an unscripted neighbourhood discovery.`,
    missions: [
      `Follow a side lane within 400m of ${spotA} you haven't walked this month`,
      `Ask a local vendor or shopkeeper for one hidden gem near ${spotB}`,
      `Finish with a quick 2-minute Two Truths & a Lie round`,
    ],
    secretTask: 'Go 15 full minutes without checking social feeds between stops.',
  };
}

function inferUsualKindsFromHistory(
  interestsLower: string[],
  foodPrefsLower: string[],
  pastTitles: string[],
  lovedTitles: string[]
): Set<VenueKind> {
  const usual = new Set<VenueKind>();
  const combined = [...interestsLower, ...foodPrefsLower, ...pastTitles, ...lovedTitles].join(' ').toLowerCase();
  if (/\b(cafe|coffee|chai|bakery|bistro|book)\b/.test(combined)) usual.add('cafe');
  if (/\b(food|dinner|lunch|street|pizza|burger|biryani|chaat|tasting)\b/.test(combined)) usual.add('food');
  if (/\b(sport|game|gaming|arcade|bowl|badminton|turf|tournament)\b/.test(combined)) usual.add('play_mall');
  if (/\b(park|walk|lake|trail|outdoor|sunset|photo)\b/.test(combined)) usual.add('park');
  return usual;
}

function scoreVenueForContext(
  spot: LiveSpotSeed,
  moodLower: string,
  vibeLower: string,
  cravingLower: string,
  experienceLens: ExperienceLens,
  usualKinds: Set<VenueKind>,
  interestsLower: string[],
  foodPrefsLower: string[],
  competitiveStyle: string | undefined,
  indoorOutdoor: 'any' | 'indoor' | 'outdoor',
  isRainy: boolean | undefined,
  hashSeed: number,
  idx: number
): { kind: VenueKind; score: number } {
  const kind = classifyVenueKind(spot);
  let score = (((hashSeed >> ((idx % 6) * 4)) & 15) * 0.25);
  const nameLow = (spot.name || '').toLowerCase();
  const catLow = (spot.category || '').toLowerCase();

  if (experienceLens === 'anti_plan') {
    // Deliberately invert usual patterns and spotlight unexpected venue categories
    if (usualKinds.size > 0 && usualKinds.has(kind)) {
      score -= 10;
    } else {
      score += 12;
    }
    if (kind === 'culture' || kind === 'play_mall') score += 4;
    if (isMainstreamChainSpot(spot.name)) score -= 8;
  } else if (experienceLens === 'local_secrets') {
    if (isMainstreamChainSpot(spot.name)) {
      score -= 16;
    } else {
      score += 8;
    }
    if (kind === 'culture' || kind === 'cafe' || kind === 'food') score += 5;
    if (/mall|cinema|inox|pvr/i.test(nameLow)) score -= 12;
  }

  if (moodLower.includes('hungry')) {
    if (kind === 'food') score += experienceLens === 'anti_plan' ? 6 : 16;
    else if (kind === 'cafe') score += experienceLens === 'anti_plan' ? 4 : 13;
    else if (kind === 'park') score -= 8;
  } else if (moodLower.includes('competitive')) {
    if (kind === 'play_mall') score += experienceLens === 'anti_plan' ? 5 : 15;
    else if (kind === 'cafe' || kind === 'park') score += 5;
  } else if (moodLower.includes('adventur')) {
    if (kind === 'park' || kind === 'culture') score += 13;
    else if (kind === 'food') score += 6;
  } else if (moodLower.includes('social')) {
    if (kind === 'cafe' || kind === 'food') score += 11;
    else if (kind === 'play_mall') score += 9;
  } else if (moodLower.includes('bored') || moodLower.includes('lazy')) {
    if (kind === 'play_mall' || kind === 'cafe' || kind === 'culture') score += 9;
    else if (kind === 'park') score += 7;
  }

  // Craving sub-preference boost
  if (cravingLower) {
    if ((cravingLower.includes('cafe') || cravingLower.includes('coffee') || cravingLower.includes('dessert') || cravingLower.includes('chai')) && kind === 'cafe') {
      score += 8;
    }
    if ((cravingLower.includes('street') || cravingLower.includes('north') || cravingLower.includes('asian') || cravingLower.includes('dhaba') || cravingLower.includes('bite')) && kind === 'food') {
      score += 8;
    }
    if ((cravingLower.includes('arcade') || cravingLower.includes('sport') || cravingLower.includes('bowl')) && kind === 'play_mall') {
      score += 8;
    }
    if ((cravingLower.includes('nature') || cravingLower.includes('walk') || cravingLower.includes('view')) && kind === 'park') {
      score += 8;
    }
    if ((cravingLower.includes('hidden') || cravingLower.includes('art') || cravingLower.includes('culture')) && kind === 'culture') {
      score += 8;
    }
    if (nameLow.includes(cravingLower) || catLow.includes(cravingLower)) {
      score += 6;
    }
  }

  if (vibeLower === 'food_crawl' && (kind === 'food' || kind === 'cafe')) score += 8;
  if (vibeLower === 'photo_hunt' && (kind === 'park' || kind === 'culture')) score += 8;
  if (vibeLower === 'high_energy' && kind === 'play_mall') score += 8;
  if (vibeLower === 'chill_convo' && kind === 'cafe') score += 8;
  if (vibeLower === 'mystery_drift' && (kind === 'culture' || kind === 'park')) score += 7;

  if (isRainy || indoorOutdoor === 'indoor') {
    if (kind === 'park') score -= 12;
    else score += 4;
  } else if (indoorOutdoor === 'outdoor') {
    if (kind === 'park' || kind === 'culture') score += 8;
    else if (kind === 'play_mall') score -= 6;
  }

  if (experienceLens !== 'anti_plan') {
    if (competitiveStyle === 'competitive' && kind === 'play_mall') score += 4;
    if (foodPrefsLower.some((f) => f.includes('cafe') || f.includes('coffee')) && kind === 'cafe') score += 3.5;
    if (foodPrefsLower.some((f) => f.includes('street') || f.includes('chaat')) && kind === 'food') score += 3.5;
    if (interestsLower.some((i) => i.includes('photo') || i.includes('nature') || i.includes('walk')) && kind === 'park') score += 4;
    if (interestsLower.some((i) => i.includes('sport') || i.includes('game')) && kind === 'play_mall') score += 4;
  }

  // Prefer verified named venues slightly closer to user
  if (typeof spot.distanceKm === 'number' && spot.distanceKm <= 4) score += 2.5;

  return { kind, score };
}

function selectBlueprintForVenue(
  venueKind: VenueKind,
  moodLower: string,
  vibeLower: string,
  cravingLower: string,
  experienceLens: ExperienceLens,
  slotType: 'morning' | 'afternoon' | 'evening' | 'night',
  interestsLower: string[],
  socialEnergy: string | undefined,
  competitiveStyle: string | undefined,
  isRainy: boolean | undefined,
  usedBlueprintIds: Set<string>,
  seed: number
): ComboBlueprint {
  const compatible = COMBO_BLUEPRINTS.filter((bp) => bp.compatibleKinds.includes(venueKind));
  const candidates = compatible.length > 0 ? compatible : COMBO_BLUEPRINTS;

  const ranked = candidates
    .map((bp, i) => {
      const rotationBoost = (((seed + i * 5) % Math.max(1, candidates.length)) * 0.9);
      let score = (((seed >> (i * 3)) & 7) * 0.45) + rotationBoost;
      if (!usedBlueprintIds.has(bp.id)) score += 9;
      // Time-of-day suitability so morning/afternoon/night don't look like sunset photo+chai
      if (bp.idealSlots.includes(slotType)) {
        score += 6.5;
      } else {
        score -= 4.5;
      }

      if (experienceLens === 'anti_plan' && bp.id === 'anti_routine_shakeup') score += 10;
      if (experienceLens === 'local_secrets' && bp.id === 'mystery_trail') score += 9;

      if (moodLower && bp.moodMatches.some((m) => moodLower.includes(m) || m.includes(moodLower))) {
        score += 7.5;
      }
      if (vibeLower) {
        if (vibeLower === 'food_crawl' && bp.id === 'tasting_blitz') score += 6.5;
        if (vibeLower === 'photo_hunt' && (bp.id === 'visual_drift_hunt' || bp.id === 'sunrise_breeze_circuit')) score += 6.5;
        if (vibeLower === 'mystery_drift' && bp.id === 'mystery_trail') score += 6.5;
        if (vibeLower === 'high_energy' && bp.id === 'micro_tournament') score += 6.5;
        if (vibeLower === 'chill_convo' && bp.id === 'cafe_curiosity') score += 6.5;
      }
      if (cravingLower) {
        if ((cravingLower.includes('street') || cravingLower.includes('north') || cravingLower.includes('asian') || cravingLower.includes('dessert')) && bp.id === 'tasting_blitz') {
          score += 5;
        }
        if ((cravingLower.includes('cafe') || cravingLower.includes('coffee')) && bp.id === 'cafe_curiosity') {
          score += 5;
        }
      }
      for (const interest of interestsLower) {
        if (bp.interestMatches.some((m) => interest.includes(m) || m.includes(interest))) {
          score += experienceLens === 'anti_plan' ? -2 : 2.5;
        }
      }
      if (competitiveStyle === 'competitive' && bp.id === 'micro_tournament') score += 4.5;
      if (socialEnergy === 'introverted' && (bp.id === 'cafe_curiosity' || bp.id === 'sunrise_breeze_circuit')) {
        score += 3;
      }
      if (socialEnergy === 'extroverted' && (bp.id === 'micro_tournament' || bp.id === 'tasting_blitz')) {
        score += 3;
      }
      if (isRainy && !bp.indoorFriendly) score -= 9;
      return { bp, score };
    })
    .sort((a, b) => b.score - a.score);

  return ranked[0].bp;
}

export function buildPersonalizedComboCards(
  input: PersonalizedComboInput & { indoorOutdoor?: 'any' | 'indoor' | 'outdoor' }
): AdaptiveRecommendationCard[] {
  const locality = (input.locality || input.city || 'Nearby').trim();
  const city = (input.city || locality).trim();
  const interestsLower = (input.interests ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const foodPrefsLower = (input.foodPreferences ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const personalityTraitsLower = (input.personalityTraits ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const moodLower = (input.mood || '').trim().toLowerCase();
  const vibeLower = (input.vibe || '').trim().toLowerCase();
  const cravingLower = (input.craving || '').trim().toLowerCase();
  const experienceLens: ExperienceLens = input.experienceLens || 'curated';
  const promptLower = (input.promptText || '').trim().toLowerCase();
  const rawBudget = input.budgetMax;
  const isZeroBudget = rawBudget === 0;
  const budgetCap = isZeroBudget ? 0 : Math.max(100, Math.min(Number(rawBudget || 350), 5000));
  const targetDuration = Math.max(30, Math.min(300, Number(input.durationMinutes || 90)));

  const scheduleWin = computeScheduleWindow({
    mode: input.scheduleMode || 'now',
    localHour: typeof input.localHour === 'number' ? input.localHour : new Date().getHours(),
    localMinute: typeof input.localMinute === 'number' ? input.localMinute : new Date().getMinutes(),
    durationMinutes: targetDuration,
  });

  const crewLabel =
    input.companionNames && input.companionNames.length > 0
      ? input.companionNames.slice(0, 3).map((n) => n.split(' ')[0]).join(' & ')
      : input.mode === 'just_me'
      ? 'your own pace'
      : input.mode === 'meet_people'
      ? 'new faces nearby'
      : 'your crew';

  const variationSeed = Math.max(0, Math.round(input.variationSeed ?? input.seedOffset ?? 0));
  const combinedExcludes = [
    ...(input.excludeTitles ?? []),
    ...(input.rejectedTitles ?? []),
  ];
  const excludeSet = new Set(
    combinedExcludes
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
  const lovedSet = new Set(
    (input.lovedTitles ?? []).map((s) => s.trim().toLowerCase()).filter(Boolean)
  );
  const usualKinds = inferUsualKindsFromHistory(
    interestsLower,
    foodPrefsLower,
    input.pastActivities ?? [],
    input.lovedTitles ?? []
  );
  const effectiveMoods = [moodLower, ...(input.companionMoods ?? []).map((m) => m.toLowerCase())].filter(Boolean);
  const effectiveMoodCombined = effectiveMoods.join(' ');

  const personalSeed = computeDeterministicHash(
    `${input.userId}|${interestsLower.join(',')}|${foodPrefsLower.join(',')}|${input.socialEnergy || ''}|${input.competitiveVsRelaxed || ''}|${personalityTraitsLower.join(',')}|${effectiveMoodCombined}|${vibeLower}|${cravingLower}|${experienceLens}|${scheduleWin.slotType}|${promptLower}|${locality}|${input.seedOffset ?? 0}|v:${variationSeed}`
  );

  // Clean & dedupe live venues so we never pick hospitals/junk, closed spots, excluded categories, or duplicate venues
  const excludedCategories = input.excludedCategories ?? [];
  const cleanedLiveSpots = dedupeVenues(input.liveSpots ?? [], locality).filter(
    (s) =>
      s.openNow !== false &&
      !matchesExclusion({ category: s.category, exactVenue: s.name, title: s.name }, excludedCategories)
  );
  const fallbackPool = getDefaultSpotNames(locality, city, personalSeed + variationSeed)
    .map((s) => ({
      ...s,
      lat: input.originLat,
      lng: input.originLng,
    }))
    .filter(
      (s) =>
        !matchesExclusion({ category: s.category, exactVenue: s.name, title: s.name }, excludedCategories)
    );

  const rawPool: LiveSpotSeed[] = cleanedLiveSpots.length > 0 ? cleanedLiveSpots : fallbackPool;

  const isExcludedSpot = (spotName: string) => {
    const key = spotName.trim().toLowerCase();
    if (!key) return false;
    if (excludeSet.has(key)) return true;
    for (const ex of excludeSet) {
      if (ex.length >= 4 && (key.includes(ex) || ex.includes(key))) {
        return true;
      }
    }
    return false;
  };

  // Rank venues directly against Mood, Craving, Lens, Personality, Radius & Feedback
  const maxRadiusKm = typeof input.radiusKm === 'number' && input.radiusKm > 0 ? input.radiusKm : 12;
  const rankedAll = rawPool
    .map((spot, idx) => {
      const scored = scoreVenueForContext(
        spot,
        effectiveMoodCombined || moodLower,
        vibeLower,
        cravingLower,
        experienceLens,
        usualKinds,
        interestsLower,
        foodPrefsLower,
        input.competitiveVsRelaxed,
        input.indoorOutdoor || 'any',
        input.isRainy,
        personalSeed,
        idx
      );
      const jitter = variationSeed > 0 ? (((personalSeed + idx * 17 + variationSeed * 11) % 7) * 0.9) : 0;
      const radiusPenalty =
        typeof spot.distanceKm === 'number' && spot.distanceKm > maxRadiusKm ? -10 : 0;
      const lovedBoost =
        experienceLens !== 'anti_plan' && lovedSet.has(spot.name.trim().toLowerCase()) ? 3.5 : 0;
      return {
        spot,
        kind: scored.kind,
        score: scored.score + jitter + radiusPenalty + lovedBoost,
        excluded: isExcludedSpot(spot.name),
      };
    })
    .sort((a, b) => b.score - a.score);

  const freshRanked = rankedAll.filter((item) => !item.excluded);
  const previouslyShownRanked = rankedAll.filter((item) => item.excluded);

  const rotatedFresh =
    variationSeed > 0 && freshRanked.length > 4
      ? [
          ...freshRanked.slice((variationSeed * 2) % freshRanked.length),
          ...freshRanked.slice(0, (variationSeed * 2) % freshRanked.length),
        ]
      : freshRanked;

  const prioritizedVenues = [...rotatedFresh, ...previouslyShownRanked];
  const rankedVenues = prioritizedVenues;

  const chosenVenues: Array<{ spot: LiveSpotSeed; kind: VenueKind }> = [];
  const usedNames = new Set<string>();
  const usedKinds = new Set<VenueKind>();

  for (const item of rotatedFresh) {
    if (chosenVenues.length >= 4) break;
    const key = item.spot.name.trim().toLowerCase();
    if (usedNames.has(key)) continue;
    if (chosenVenues.length < 2 || !usedKinds.has(item.kind)) {
      chosenVenues.push({ spot: item.spot, kind: item.kind });
      usedNames.add(key);
      usedKinds.add(item.kind);
    }
  }
  for (const item of rotatedFresh) {
    if (chosenVenues.length >= 3) break;
    const key = item.spot.name.trim().toLowerCase();
    if (usedNames.has(key)) continue;
    chosenVenues.push({ spot: item.spot, kind: item.kind });
    usedNames.add(key);
  }
  for (const fb of fallbackPool) {
    if (chosenVenues.length >= 3) break;
    const key = fb.name.trim().toLowerCase();
    if (usedNames.has(key) || isExcludedSpot(fb.name)) continue;
    chosenVenues.push({ spot: fb, kind: classifyVenueKind(fb) });
    usedNames.add(key);
  }
  for (const item of previouslyShownRanked) {
    if (chosenVenues.length >= 3) break;
    const key = item.spot.name.trim().toLowerCase();
    if (usedNames.has(key)) continue;
    chosenVenues.push({ spot: item.spot, kind: item.kind });
    usedNames.add(key);
  }

  const usedBlueprintIds = new Set<string>();
  const effectiveFormat: ExperienceFormat =
    input.experienceFormat ||
    (experienceLens === 'anti_plan' ||
    experienceLens === 'local_secrets' ||
    experienceLens === 'surprise'
      ? experienceLens
      : 'curated');

  const rawCards = chosenVenues.slice(0, 4).map(({ spot: spotAObj, kind }, cardIndex) => {
    const bp = selectBlueprintForVenue(
      kind,
      moodLower,
      vibeLower,
      cravingLower,
      experienceLens,
      scheduleWin.slotType,
      interestsLower,
      input.socialEnergy,
      input.competitiveVsRelaxed,
      input.isRainy,
      usedBlueprintIds,
      personalSeed + cardIndex * 17 + variationSeed * 29
    );
    usedBlueprintIds.add(bp.id);

    const secondaryOffset = (variationSeed + cardIndex + 1) % Math.max(1, rankedVenues.length);
    const rotatedForB = [
      ...rankedVenues.slice(secondaryOffset),
      ...rankedVenues.slice(0, secondaryOffset),
    ];
    const spotBObj =
      rotatedForB.find((v) => v.spot.name.trim().toLowerCase() !== spotAObj.name.trim().toLowerCase())?.spot ||
      fallbackPool[(cardIndex + 1 + variationSeed) % Math.max(1, fallbackPool.length)] ||
      spotAObj;

    const spotA = spotAObj.name.trim();
    const spotB =
      spotBObj.name.trim().toLowerCase() === spotA.toLowerCase()
        ? `${locality} High Street`
        : spotBObj.name.trim();

    const realLat = typeof spotAObj.lat === 'number' ? spotAObj.lat : input.originLat;
    const realLng = typeof spotAObj.lng === 'number' ? spotAObj.lng : input.originLng;
    const realAddr = spotAObj.area?.trim() || `${locality}, ${city}`;
    const shortPocket = extractShortPocket(realAddr, locality);
    const phraseSeed = personalSeed + cardIndex * 31 + variationSeed * 53;

    const cardDuration = Math.max(
      40,
      Math.min(targetDuration, Math.round((targetDuration * (0.85 + (cardIndex % 2) * 0.08)) / 5) * 5)
    );
    // Card index 1 gets an extra budget-friendly calibration so we always offer an affordable option
    const rawPerPerson = isZeroBudget
      ? 0
      : Math.max(
          50,
          Math.min(
            budgetCap,
            Math.round(
              (budgetCap * (cardIndex === 1 ? Math.min(0.45, bp.budgetRatio) : bp.budgetRatio)) / 25
            ) * 25
          )
        );
    const perPerson = rawPerPerson;
    const groupMultiplier = input.mode === 'just_me' ? 1 : Math.max(2, (input.companionNames?.length ?? 1) + 1);
    const partnerTag = cardIndex === 0 && input.partnerPerkHint ? input.partnerPerkHint : '';

    const partA = bp.partA(spotA, shortPocket, partnerTag, scheduleWin.slotType);
    const partB = bp.partB(spotB, crewLabel, scheduleWin.slotType);
    const title = bp.titleTemplate(spotA, locality, scheduleWin.slotType);

    const traitPieces: string[] = [];
    if (experienceLens === 'anti_plan') {
      traitPieces.push('off-routine pivot');
    } else if (experienceLens === 'local_secrets') {
      traitPieces.push(`hidden lane around ${shortPocket}`);
    } else if (experienceLens === 'surprise') {
      traitPieces.push('mystery drop within budget');
    }
    if (cravingLower) traitPieces.push(cravingLower.replace(/_/g, ' '));
    if (interestsLower.length > 0 && experienceLens !== 'anti_plan') {
      traitPieces.push(`${interestsLower.slice(0, 2).join(' & ')}`);
    }
    if (input.competitiveVsRelaxed && input.competitiveVsRelaxed !== 'balanced') {
      traitPieces.push(`${input.competitiveVsRelaxed} tempo`);
    }
    if (foodPrefsLower.length > 0 && (kind === 'cafe' || kind === 'food') && experienceLens !== 'anti_plan') {
      traitPieces.push(foodPrefsLower[0].replace(/_/g, ' '));
    }
    const whyInterest =
      traitPieces.length > 0
        ? `Matched to ${traitPieces.slice(0, 3).join(' · ')}`
        : `${shortPocket} two-stop route`;

    const displayCategory = spotAObj.category || bp.category;
    const placeOverview = buildPlaceOverviewText(
      spotA,
      kind,
      realAddr,
      displayCategory,
      experienceLens,
      spotAObj.rating
    );

    const t0 = buildStepTimestamp(scheduleWin.startHour, scheduleWin.startMinute, 0);
    const t1 = buildStepTimestamp(scheduleWin.startHour, scheduleWin.startMinute, Math.round(cardDuration * 0.45));
    const t2 = buildStepTimestamp(scheduleWin.startHour, scheduleWin.startMinute, Math.round(cardDuration * 0.85));

    const mapsLink = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${spotA}, ${realAddr}`)}`;

    const direction = computeCompassDirection(input.originLat, input.originLng, realLat, realLng);
    const distLabel =
      typeof spotAObj.distanceKm === 'number' ? `~${spotAObj.distanceKm} km away` : 'nearby';
    const surpriseClues = {
      directionHint: `Head ${direction} (${distLabel}) — ${
        bp.indoorFriendly ? 'casual indoor fit' : 'wear walking shoes'
      }.`,
      neighborhoodHint: `${displayCategory} pocket near ${shortPocket} · ${
        perPerson === 0 ? 'Free' : `under ₹${perPerson}`
      }.`,
      commuteWarmup:
        input.mode === 'just_me'
          ? 'Keep maps collapsed until arrival and queue an unfamiliar album.'
          : 'Lock in your guess on the spot type before stepping out.',
      unlockPrompt: `Tap near ${shortPocket} to reveal the exact spot & challenge.`,
      encoreTwist: `Bonus stop after Part 1: follow the clue toward ${spotB}.`,
    };

    const orderInstruction = isZeroBudget
      ? `Follow the free ${displayCategory.toLowerCase()} loop (~${cardDuration}m total)`
      : bp.orderLine(foodPrefsLower, input.craving);

    const arriveLine = pickVariant(
      [
        `${t0} · Meet at ${spotA} (${shortPocket})`,
        `${t0} · Start at ${spotA} on ${shortPocket}`,
        `Head straight to ${spotA} (${shortPocket}) by ${t0}`,
        `Drop in at ${spotA} (${shortPocket}) at ${t0}`,
      ],
      phraseSeed + cardIndex
    );

    const orderLead = orderInstruction.replace(
      /^(Whatever|House|Shared|Local|Cold|Hot|Seasonal|Classic|Iced|Fresh|Street|Steaming|Signature|Just|Follow)\b/,
      (m) => m.toLowerCase()
    );

    const doLine = isZeroBudget
      ? pickVariant(
          [
            `Walk the ${shortPocket} stretch — zero spend needed`,
            `Run the free ${cardDuration}m loop around ${spotA}`,
            `Grab water & tackle the ${spotA} open trail`,
          ],
          phraseSeed + 3 + cardIndex
        )
      : pickVariant(
          input.mode === 'just_me'
            ? [
                `Get ${orderLead}`,
                `Try: ${orderInstruction}`,
                `Pick ${orderLead} — skip usual defaults`,
                `Order ${orderLead} at the counter`,
              ]
            : [
                `Get ${orderLead}`,
                `Try: ${orderInstruction}`,
                `Pick ${orderLead} — skip usual defaults`,
                `Split ${orderLead} at the table`,
              ],
          phraseSeed + 5 + cardIndex
        );

    const nextMoveLine = pickVariant(
      [
        `${t1} · Walk toward ${spotB} for round 2`,
        `At ${t1}, cut over to ${spotB} nearby`,
        `${t1} · Switch spots to ${spotB} before wrapping`,
        `Follow ${shortPocket} straight to ${spotB} at ${t1}`,
      ],
      phraseSeed + 7 + cardIndex
    );

    const spendOrTwistLine = pickVariant(
      [
        perPerson === 0 ? `Free loop · Zero cover charge` : `Keep it under ₹${perPerson} each · phones down 15m`,
        perPerson === 0 ? `₹0 plan · Snap 1 candid on the walk` : `Budget ~₹${perPerson}/person · snap 1 frame before leaving`,
        perPerson === 0 ? `Free entry · Take the quiet side street back` : `Spend ~₹${perPerson} · winner picks walk-back song`,
      ],
      phraseSeed + 11 + cardIndex
    );

    const hookPoolByFormat: Record<string, string[]> = {
      mystery_meetup: [
        `Clues unlock step-by-step near ${shortPocket} on arrival.`,
        `Exact spot near ${shortPocket} stays sealed until you step in.`,
        `Blind stop at ${shortPocket} + mystery walk past ${spotB}.`,
      ],
      city_quest: [
        `Turns ${shortPocket} blocks into a live 2-stop hunt past ${spotB}.`,
        `Timed street challenge linking ${spotA} and ${spotB}.`,
        `Spot local clues between ${spotA} and ${spotB}.`,
      ],
      random_roulette: [
        `Zero-routine spin around ${shortPocket}: ${spotA} to ${spotB}.`,
        `Randomized ${shortPocket} pairing you wouldn't usually pick.`,
        `Swaps same-old spots for ${spotA} + ${spotB}.`,
      ],
      break_the_ice: [
        `Built around easy communal seating & quick openers at ${spotA}.`,
        `Zero-awkwardness table prompts inside ${spotA} (${shortPocket}).`,
        `Shared plates + rapid table game at ${spotA}.`,
      ],
      anti_plan: [
        `Ditches your default circuit for ${spotA} on ${shortPocket}.`,
        `Inverts autopilot: unfamiliar order at ${spotA}, walk to ${spotB}.`,
        `Anti-routine pick around ${shortPocket} with zero repeats.`,
      ],
      local_secrets: [
        `Skips busy chains for ${spotA} tucked off ${shortPocket}.`,
        `Side-lane local favorite at ${spotA} + ${spotB}.`,
        `Indie neighborhood pocket near ${shortPocket}.`,
      ],
    };

    const defaultHooks = bp.tags.includes('competitive')
      ? [
          `3-round bracket at ${spotA}; loser handles shakes at ${spotB}.`,
          `Fast rivalry at ${spotA} (${shortPocket}) with post-game wrap at ${spotB}.`,
          `Skip small talk — settle scores over 3 rounds at ${spotA}.`,
        ]
      : [
          `Direct 2-stop hop on ${shortPocket}: ${spotA} to ${spotB}.`,
          `Pairs ${spotA} counter picks with an easy detour past ${spotB}.`,
          `Start at ${spotA} (${shortPocket}), wrap light near ${spotB}.`,
          `Quick ${cardDuration}m loop linking ${spotA} and ${spotB}.`,
        ];

    const variedDiff = pickVariant(
      hookPoolByFormat[effectiveFormat] || defaultHooks,
      phraseSeed + 13 + cardIndex * 3
    );

    const antiPlanDesc =
      experienceLens === 'anti_plan'
        ? pickVariant(
            [
              `Flip autopilot at ${spotA} (${shortPocket}), then walk past ${spotB}.`,
              `Zero-default run: start at ${spotA} in ${shortPocket}, wrap at ${spotB}.`,
            ],
            phraseSeed + 17
          )
        : experienceLens === 'local_secrets'
        ? pickVariant(
            [
              `Skip crowded hubs — slip into ${spotA} (${shortPocket}) and finish near ${spotB}.`,
              `Hidden pocket pick: ${spotA} off ${shortPocket}, followed by ${spotB}.`,
            ],
            phraseSeed + 19
          )
        : bp.descriptionTemplate(spotA, spotB, shortPocket, crewLabel, scheduleWin.slotType);

    return {
      id: `combo_${bp.id}_${input.userId}_${personalSeed % 997}_${cardIndex}`,
      suggestionKey: `combo:${bp.id}:${experienceLens}:${spotA.toLowerCase().replace(/[^a-z0-9]+/g, '-')}:${cardIndex}`,
      title,
      comboSummary: `${displayCategory} · ${shortPocket}`,
      comboPartA: partA,
      comboPartB: partB,
      venuePerkLabel: cardIndex === 0 && input.partnerPerkHint ? input.partnerPerkHint : undefined,
      description: antiPlanDesc,
      placeOverview,
      experienceLens,
      surpriseClues,
      category: displayCategory,
      location: realAddr,
      estimatedBudget: perPerson,
      durationMinutes: cardDuration,
      suggestedTimeSlot: scheduleWin.slotType,
      scheduleMode: scheduleWin.mode,
      isOffCampus: true,
      moodTags: bp.tags,
      whyItFits: `${whyInterest}${input.mood ? ` · ${input.mood} mood` : ''}${input.companionTraitsSummary ? ` · ${crewLabel}` : ''} · ${scheduleWin.windowLabel}`,
      logicReasons: [
        { factor: 'Venue', detail: `${spotA} · ${shortPocket}` },
        { factor: 'Vibe Match', detail: `${whyInterest}${input.mood ? ` (${input.mood})` : ''}` },
        { factor: 'Window & Spend', detail: `${scheduleWin.windowLabel} · ${perPerson === 0 ? 'Free' : `~₹${perPerson}/person`}` },
      ],
      starterTip: bp.insiderTip(shortPocket, scheduleWin.slotType),
      bestWindow: scheduleWin.windowLabel,
      idealGroupSize: bp.idealSize(input.mode),
      source: (spotAObj.sourceLabel ? 'google_place' : 'ai_custom') as AdaptiveRecommendationCard['source'],
      verifiedSourceLabel: spotAObj.sourceLabel || 'Local Guide',
      lat: realLat,
      lng: realLng,
      distanceKm: spotAObj.distanceKm ?? null,
      googleMapsUri: mapsLink,
      exactVenue: spotA,
      exactAddress: realAddr,
      imageUrl: spotAObj.imageUrl || undefined,
      venueRating: spotAObj.rating ?? null,
      openNow: spotAObj.openNow ?? null,
      suggestedGameId: bp.suggestedGameId,
      whatToDo:
        input.mode === 'just_me'
          ? `Solo route at ${spotA} (${shortPocket}) — ${partA.charAt(0).toLowerCase() + partA.slice(1)}, then walk to ${spotB}.`
          : input.mode === 'meet_people'
          ? `Open mixer at ${spotA} (${shortPocket}) — grab a communal table, meet locals, wrap near ${spotB}.`
          : `Squad run at ${spotA} (${shortPocket}) with ${crewLabel} — ${partA.charAt(0).toLowerCase() + partA.slice(1)}, then ${spotB}.`,
      whatToOrder: isZeroBudget ? 'Just water — zero spend needed.' : bp.orderLine(foodPrefsLower, input.craving),
      insiderTip: bp.insiderTip(shortPocket, scheduleWin.slotType),
      transitTips: bp.transitTip(shortPocket),
      travelRequirement: bp.transitTip(shortPocket),
      involveOthersOption:
        input.mode === 'just_me'
          ? 'Keep solo or ping 1 friend last minute.'
          : input.mode === 'meet_people'
          ? 'Open to locals nearby sharing this mood.'
          : `Ready for ${crewLabel} — lock in to notify everyone.`,
      sideQuestChallenge: buildSideQuestForBlueprint(
        bp.id,
        spotA,
        spotB,
        perPerson,
        shortPocket,
        input.competitiveVsRelaxed === 'competitive' || moodLower.includes('competitive'),
        input.mode
      ),
      costBreakdown: {
        perPerson,
        groupTotal: perPerson * groupMultiplier,
        note:
          perPerson === 0
            ? 'Free loop — no spend required'
            : `Both stops for ${groupMultiplier === 1 ? '1 person' : `${groupMultiplier} people`}`,
      },
      experienceFormat: effectiveFormat,
      priceConfidence: 'estimated' as const,
      bookingStatus: 'suggested_unconfirmed' as const,
      whatMakesItDifferent: variedDiff,
      detailedItinerary:
        input.mode === 'just_me'
          ? [
              {
                time: t0,
                stepTitle: partA,
                stepDescription: `Reach ${spotA} (${shortPocket}) and take a counter or corner seat.`,
              },
              {
                time: t1,
                stepTitle: 'Midway Unplug (20m)',
                stepDescription: isZeroBudget
                  ? 'Pocket phone, take in the street rhythm, keep moving unhurried.'
                  : `${orderInstruction} — zero phone checks for 20 minutes.`,
              },
              {
                time: t2,
                stepTitle: partB,
                stepDescription: `Walk down toward ${spotB} and snap 1 frame before heading back.`,
              },
            ]
          : input.mode === 'meet_people'
          ? [
              {
                time: t0,
                stepTitle: partA,
                stepDescription: `Grab seats near the open counter at ${spotA} (${shortPocket}).`,
              },
              {
                time: t1,
                stepTitle: 'Easy Openers',
                stepDescription: `Ask a neighbor their go-to pick or start a fast table round.`,
              },
              {
                time: t2,
                stepTitle: partB,
                stepDescription: `Walk toward ${spotB}, trade local recommendations, wrap light.`,
              },
            ]
          : [
              {
                time: t0,
                stepTitle: partA,
                stepDescription: `Meet outside ${spotA} (${shortPocket}); phones down for the first 15m.`,
              },
              {
                time: t1,
                stepTitle: partB,
                stepDescription: `Cut across to ${spotB} while energy stays high for round 2.`,
              },
              {
                time: t2,
                stepTitle: 'Quick Challenge & Split',
                stepDescription: `Finish the prompt, snap 1 frame (${perPerson === 0 ? 'Free' : `~₹${perPerson}/person`}).`,
              },
            ],
      actionPointers: [arriveLine, doLine, nextMoveLine, spendOrTwistLine],
    };
  });

  const enforced = enforceConstraintsAndRank(
    rawCards,
    {
      budgetMax: budgetCap,
      durationMaxMinutes: targetDuration,
      radiusKm: maxRadiusKm,
      excludedCategories,
      indoorOutdoor: input.indoorOutdoor || 'any',
      groupSize: input.mode === 'just_me' ? 1 : Math.max(2, (input.companionNames?.length ?? 1) + 1),
      interests: input.interests,
      mood: input.mood,
      recentlyShownOrRejected: combinedExcludes,
    },
    rawPool,
    effectiveFormat
  );

  return enforced.cards;
}

export interface MultiplayerGameRecommendation {
  gameId: PartyGameId;
  title: string;
  tagline: string;
  playersLabel: string;
  durationLabel: string;
  category: 'party' | 'deduction_quiz' | 'arcade';
  matchReason: string;
  suggestedRoster: string[];
  suggestedGroupId: number | null;
  suggestedGroupName: string | null;
  comboTwist: string;
  score: number;
}

const GAME_AFFINITY_MAP: Partial<Record<PartyGameId, { interests: string[]; energy: string[]; twist: string }>> = {
  imposter: {
    interests: ['debate', 'movies', 'gaming', 'comedy', 'board games', 'strategy'],
    energy: ['balanced', 'extroverted'],
    twist: 'Winner picks the chai/coffee table spot next',
  },
  mafia: {
    interests: ['theater', 'debate', 'gaming', 'late night', 'mystery'],
    energy: ['extroverted', 'balanced'],
    twist: 'Play one rapid 10-min Dusk round while waiting for food',
  },
  music_guess: {
    interests: ['music', 'concerts', 'indie', 'bollywood', 'singing', 'road trips'],
    energy: ['extroverted', 'balanced', 'introverted'],
    twist: 'Play synth clues out loud at the table—loser queues the group playlist',
  },
  charades: {
    interests: ['cinema', 'movies', 'comedy', 'acting', 'drama', 'sports'],
    energy: ['extroverted'],
    twist: 'Use local street landmarks or college memories as clues',
  },
  group_quiz: {
    interests: ['trivia', 'tech', 'food', 'sports', 'reading', 'history', 'quiz'],
    energy: ['introverted', 'balanced', 'extroverted'],
    twist: 'Team 2v2 battle with custom AI topic on your hangout city',
  },
  most_likely_to: {
    interests: ['hangouts', 'friends', 'hostel', 'travel', 'memes'],
    energy: ['extroverted', 'balanced'],
    twist: 'Everyone reveals why they voted before turning the card',
  },
  word_association: {
    interests: ['writing', 'books', 'debate', 'rapid', 'poetry'],
    energy: ['balanced', 'introverted'],
    twist: '5-second timer per turn—hesitate and buy the table fries',
  },
  personality_guess: {
    interests: ['psychology', 'philosophy', 'coffee', 'deep talks', 'indie'],
    energy: ['introverted', 'balanced'],
    twist: 'Best paired with late-night coffee and small 3-5 friend groups',
  },
  would_you_rather: {
    interests: ['travel', 'food', 'deep talks', 'spontaneous'],
    energy: ['introverted', 'balanced', 'extroverted'],
    twist: 'Anyone in the minority must defend their pick for 20 seconds',
  },
  two_truths: {
    interests: ['stories', 'travel', 'icebreakers', 'new friends'],
    energy: ['introverted', 'balanced'],
    twist: 'Great warm-up for reuniting friends or newly merged squads',
  },
  group_dilemmas: {
    interests: ['debate', 'ethics', 'business', 'startups', 'strategy'],
    energy: ['balanced', 'introverted'],
    twist: 'Split into Devil’s Advocate vs Pragmatist teams',
  },
  rapid_fire: {
    interests: ['comedy', 'sports', 'spontaneous', 'fitness'],
    energy: ['extroverted'],
    twist: 'Hot-seat blitz while waiting for takeout or Uber',
  },
};

export function recommendMultiplayerGamesForUser(params: {
  userId: number;
  userName: string;
  userInterests?: string[];
  socialEnergy?: 'introverted' | 'balanced' | 'extroverted';
  friends: Array<{ id: number; name: string; interests?: string[] }>;
  groups: Array<{ id: number; name: string; memberFirstNames: string[] }>;
}): MultiplayerGameRecommendation[] {
  const userFirst = (params.userName || 'You').split(' ')[0];
  const interestsLower = (params.userInterests ?? []).map((s) => s.toLowerCase());
  const friendInterestsLower = params.friends.flatMap((f) => (f.interests ?? []).map((s) => s.toLowerCase()));
  const combinedInterests = [...new Set([...interestsLower, ...friendInterestsLower])];
  const topGroup = params.groups[0] ?? null;

  const defaultRoster =
    topGroup && topGroup.memberFirstNames.length >= 2
      ? [userFirst, ...topGroup.memberFirstNames.filter((n) => n !== userFirst)].slice(0, 5)
      : [userFirst, ...params.friends.map((f) => f.name.split(' ')[0])].slice(0, 5);

  const hash = computeDeterministicHash(`${params.userId}|${combinedInterests.join(',')}`);

  const multiplayerGames = GAME_CATALOG.filter((g) => g.playersLabel !== '1+ players' || g.id === 'group_quiz');

  const scored: MultiplayerGameRecommendation[] = multiplayerGames
    .filter((g) => g.id !== 'custom_packs' && g.id !== 'pattern_blitz' && g.id !== 'hot_takes')
    .map((game, idx) => {
      const affinity = GAME_AFFINITY_MAP[game.id];
      let score = ((hash >> (idx % 12)) & 7) * 0.25;
      const matchedInterests: string[] = [];

      if (affinity) {
        for (const interest of combinedInterests) {
          if (affinity.interests.some((kw) => interest.includes(kw) || kw.includes(interest))) {
            score += 4;
            matchedInterests.push(interest);
          }
        }
        if (params.socialEnergy && affinity.energy.includes(params.socialEnergy)) {
          score += 2.5;
        }
      }
      if (params.friends.length >= 3 && game.playersLabel.includes('3+')) score += 1.5;
      if (params.friends.length <= 2 && game.playersLabel.includes('2+')) score += 1.5;
      if (game.featured) score += 1.2;

      const crewPreview =
        defaultRoster.length > 1 ? defaultRoster.slice(0, 3).join(', ') : `${userFirst} + Friends`;
      const reasonParts: string[] = [];
      if (matchedInterests.length > 0) {
        reasonParts.push(`Matches ${matchedInterests.slice(0, 2).join(' & ')}`);
      } else {
        reasonParts.push(`Fits ${params.socialEnergy || 'balanced'} squad energy`);
      }
      if (defaultRoster.length > 1) {
        reasonParts.push(`ready for ${crewPreview}`);
      } else {
        reasonParts.push('Add accepted friends to start');
      }

      return {
        gameId: game.id,
        title: game.title,
        tagline: game.tagline,
        playersLabel: game.playersLabel,
        durationLabel: game.durationLabel,
        category: game.category,
        matchReason: reasonParts.join(' · '),
        suggestedRoster: defaultRoster,
        suggestedGroupId: topGroup?.id ?? null,
        suggestedGroupName: topGroup?.name ?? null,
        comboTwist: affinity?.twist || 'Play 3 quick rounds between cafe orders',
        score,
      };
    })
    .sort((a, b) => b.score - a.score);

  return scored.slice(0, 4);
}
