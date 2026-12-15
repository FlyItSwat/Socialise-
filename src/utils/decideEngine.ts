import {
  CURATED_SUGGESTIONS,
  type CuratedSuggestion,
  type FunKit,
  type TimeSlot,
} from '../shared/constants.ts';
import type {
  ActivitySummary,
  DecideSessionOptionItem,
  DecideSessionResponseItem,
  GroupDecisionSignalItem,
} from '../types.ts';
import { ALL_ACTIVITIES, type ActivityItem } from '../shared/activityLibrary.ts';
import { isActivityUpcoming } from './scheduleExperience.ts';

export type BudgetTier = 0 | 200 | 500 | null;
export type ResolvedTimeSlot = Exclude<TimeSlot, 'any'>;
export type TravelScope = 'campus_only' | 'sonipat_nearby' | 'delhi_ncr' | 'any';
export type IndoorOutdoorFilter = 'indoor' | 'outdoor' | 'any';
export type EnergyFilter = 'low' | 'medium' | 'high' | 'any';

const LIBRARY_SUGGESTIONS: CuratedSuggestion[] = ALL_ACTIVITIES.map((act: ActivityItem) => {
  const isOff = act.locationType !== 'on_campus';
  const timeSlot =
    act.bestTimeOfDay === 'late_night'
      ? 'night'
      : act.bestTimeOfDay === 'any'
      ? 'evening'
      : act.bestTimeOfDay;
  const suitableSlots: ResolvedTimeSlot[] =
    act.bestTimeOfDay === 'any'
      ? ['morning', 'afternoon', 'evening', 'night']
      : act.bestTimeOfDay === 'late_night'
      ? ['night', 'evening']
      : [act.bestTimeOfDay as ResolvedTimeSlot];

  const fallback = buildFallbackFunKit(act.category, act.locationName);
  const carryItems =
    act.funKit.carryItems.length >= 2
      ? act.funKit.carryItems
      : [...act.funKit.carryItems, ...fallback.carryItems].slice(0, 3);
  const makeItFunTips =
    act.funKit.makeItFunTips.length >= 2
      ? act.funKit.makeItFunTips
      : [...act.funKit.makeItFunTips, ...fallback.makeItFunTips].slice(0, 3);

  return {
    id: act.activityId,
    title: act.activityName,
    description: act.description,
    category: act.category,
    relatedInterests: act.tags,
    moodTags: act.moods.map((m) => m.toLowerCase()),
    estimatedBudget: act.maximumBudget,
    suggestedTimeSlot: timeSlot as ResolvedTimeSlot,
    suitableTimeSlots: suitableSlots,
    suggestedTimeLabel: 'Right now',
    locationPreference: `${act.locationName} (${act.locationArea})`,
    isOffCampus: isOff,
    minGroupSize: act.idealGroupSizeMin,
    maxGroupSize: act.idealGroupSizeMax,
    audienceType: 'both',
    imageUrl: act.image,
    durationLabel: act.duration,
    durationMinutes: act.durationMinutes,
    energyLevel: act.energyLevel,
    indoorOrOutdoor: act.indoorOrOutdoor,
    travelScope: act.locationType === 'on_campus' ? 'campus_only' : act.locationType === 'sonipat_murthal' ? 'sonipat_nearby' : 'delhi_ncr',
    requiresTransport: act.requiresTransport,
    requiresBooking: act.requiresBooking,
    spontaneous: act.spontaneous,
    safetyNotes: act.safetyNotes,
    funKit: {
      ashokaSpotDetail: act.funKit.ashokaSpotDetail,
      carryItems,
      makeItFunTips,
    },
  };
});

export const ALL_DECIDE_SUGGESTIONS: CuratedSuggestion[] = [
  ...CURATED_SUGGESTIONS,
  ...LIBRARY_SUGGESTIONS,
];

export interface PersonMoodEntry {
  id: string;
  name: string;
  mood: string;
}

export interface AdaptiveGroupContext {
  id: number;
  name: string;
  sharedInterests: string[];
  memberInterests?: string[];
  savedIdeaTitles?: string[];
  memberCount?: number;
}

export interface GroupDecideInput {
  moodMode: 'collective' | 'individual';
  collectiveMood: string;
  personMoods: PersonMoodEntry[];
  budgetCap: BudgetTier | number;
  allowOffCampus: boolean;
  timeSlot: ResolvedTimeSlot;
  groupSize?: number;
  durationMaxMinutes?: number | null;
  travelScope?: TravelScope;
  indoorOutdoor?: IndoorOutdoorFilter;
  energyPreference?: EnergyFilter;
  shuffleOffset?: number;
  userId?: number;
  userInterests?: string[];
  selectedGroup?: AdaptiveGroupContext | null;
  adaptiveSignals?: GroupDecisionSignalItem[];
  sessionSkippedIds?: string[];
  completedHistoryTitles?: string[];
}

export interface DecideRecommendation {
  id: string;
  source: 'curated' | 'live';
  liveActivityId?: number;
  title: string;
  description: string;
  category: string;
  estimatedBudget: number;
  location: string;
  isOffCampus: boolean;
  timeLabel: string;
  imageUrl: string | null;
  score: number;
  reasonSummary: string;
  adaptiveBadge?: string;
  funKit: FunKit;
  curatedTemplate?: CuratedSuggestion;
  durationLabel: string;
  durationMinutes: number;
  minGroupSize: number;
  maxGroupSize: number;
  energyLevel: 'low' | 'medium' | 'high';
  indoorOrOutdoor: 'indoor' | 'outdoor' | 'both';
  travelScope: 'campus_only' | 'sonipat_nearby' | 'delhi_ncr';
  requiresBooking: boolean;
  requiresTransport: boolean;
  immediateFeasibilityLabel: string;
  matchedMembers: string[];
  moodFitBreakdown: string;
  practicalInstructions: string;
}

const MOOD_SYNONYMS: Record<string, string[]> = {
  bored: ['bored', 'spontaneous', 'playful', 'curious', 'social'],
  hungry: ['hungry'],
  adventurous: ['adventurous', 'explore', 'curious', 'outgoing'],
  relaxed: ['relaxed', 'chill'],
  energetic: ['energetic', 'sporty', 'playful', 'outgoing', 'adventurous'],
  social: ['social', 'outgoing', 'playful'],
  competitive: ['competitive', 'sporty', 'playful'],
  romantic: ['romantic', 'relaxed', 'chill'],
  productive: ['productive', 'creative', 'curious', 'chill'],
  chill: ['chill', 'relaxed'],
  explore: ['explore', 'adventurous', 'curious', 'cultural', 'outgoing'],
  sporty: ['sporty', 'energetic', 'competitive'],
  outgoing: ['outgoing', 'social', 'adventurous', 'explore'],
  surprise: ['spontaneous', 'outgoing', 'bored', 'playful', 'adventurous'],
};

const MOOD_FRIENDLY_LABELS: Record<string, string> = {
  bored: 'Bored',
  hungry: 'Hungry',
  adventurous: 'Adventurous',
  relaxed: 'Relaxed',
  energetic: 'Energetic',
  social: 'Social',
  competitive: 'Competitive',
  romantic: 'Romantic',
  productive: 'Productive',
  chill: 'Just chill',
  explore: 'Explore',
  sporty: 'Sporty',
  outgoing: 'Go out',
  surprise: 'Up for anything',
};

export function expandMoodSynonyms(mood: string): string[] {
  const key = mood.trim().toLowerCase();
  return MOOD_SYNONYMS[key] ?? [key];
}

function formatMoodLabel(mood: string): string {
  const key = mood.trim().toLowerCase();
  return MOOD_FRIENDLY_LABELS[key] ?? mood;
}

function buildFallbackFunKit(category: string, location: string): FunKit {
  if (category === 'Sports') {
    return {
      ashokaSpotDetail: `${location} — bring your Ashoka ID for Sports Desk check-in.`,
      carryItems: ['Ashoka ID card', 'Court/turf shoes', 'Refill water bottle for Sports Block RO cooler'],
      makeItFunTips: [
        'Run quick winner-stays-on rounds so everyone rotates in',
        'Losing squad buys Amul Parlour cones or Rasananda coolers right after',
      ],
    };
  }
  if (category === 'Food' || category === 'Cafes') {
    return {
      ashokaSpotDetail: `${location} — easy campus food & drink stop.`,
      carryItems: ['Uno / Monopoly Deal deck from RH pantry', 'UPI split app'],
      makeItFunTips: [
        'Deal a quick Uno or Hot-Takes round while orders are being made',
        'Walk AC04 Lawns or OAT Steps together afterwards',
      ],
    };
  }
  return {
    ashokaSpotDetail: `${location} — Ashoka campus gathering spot.`,
    carryItems: ['Portable speaker or card deck', 'Water bottle from AC/RH RO cooler'],
    makeItFunTips: [
      'Kick off with 2 rounds of Who’s Most Likely To or Never Have I Ever',
      'Snap candid group photos in Memories only if the crew wants to remember the night',
    ],
  };
}

export type SoloFilterTab = 'all' | 'sports' | 'workshops' | 'open_groups';

export function getAutoTimeSlot(date: Date = new Date()): ResolvedTimeSlot {
  const hour = date.getHours();
  if (hour >= 5 && hour < 12) return 'morning';
  if (hour >= 12 && hour < 17) return 'afternoon';
  if (hour >= 17 && hour < 21) return 'evening';
  return 'night';
}

export function formatTimeSlotLabel(slot: ResolvedTimeSlot): string {
  switch (slot) {
    case 'morning':
      return 'Morning';
    case 'afternoon':
      return 'Afternoon';
    case 'evening':
      return 'Evening';
    case 'night':
      return 'Night';
  }
}

export function formatDurationLabel(minutes: number): string {
  if (minutes <= 40) return '30–40 mins';
  if (minutes <= 60) return '45–60 mins';
  if (minutes <= 95) return '75–90 mins';
  if (minutes <= 140) return '2 hrs';
  return '2.5–3 hrs';
}

export function isLikelyOffCampusLocation(location: string, isOffCampusFlag?: boolean): boolean {
  if (isOffCampusFlag === true) return true;
  if (isOffCampusFlag === false) return false;
  const lower = location.toLowerCase();
  return (
    lower.includes('off-campus') ||
    lower.includes('off campus') ||
    lower.includes('highway') ||
    lower.includes('murthal') ||
    lower.includes('connaught') ||
    lower.includes('khan market') ||
    lower.includes('city ')
  );
}

function inferTravelScope(
  location: string,
  isOffCampus: boolean,
  explicit?: 'campus_only' | 'sonipat_nearby' | 'delhi_ncr'
): 'campus_only' | 'sonipat_nearby' | 'delhi_ncr' {
  if (explicit) return explicit;
  if (!isOffCampus) return 'campus_only';
  const lower = location.toLowerCase();
  if (
    lower.includes('delhi') ||
    lower.includes('majnu') ||
    lower.includes('hudson') ||
    lower.includes('connaught') ||
    lower.includes('hauz khas') ||
    lower.includes('khan market') ||
    lower.includes('chandni')
  ) {
    return 'delhi_ncr';
  }
  return 'sonipat_nearby';
}

function buildAdaptiveMaps(input: GroupDecideInput) {
  const signals = input.adaptiveSignals ?? [];
  const selectedGroupId = input.selectedGroup?.id ?? null;

  const categoryAffinity = new Map<string, number>();
  const itemSignalBoost = new Map<string, number>();
  let positiveCount = 0;
  let skippedCount = (input.sessionSkippedIds ?? []).length;

  for (const sig of signals) {
    const weight = selectedGroupId !== null && sig.groupId === selectedGroupId ? 2 : 1;
    if (sig.signal === 'launched' || sig.signal === 'planned' || sig.signal === 'completed') {
      positiveCount++;
      categoryAffinity.set(
        sig.category,
        (categoryAffinity.get(sig.category) ?? 0) + 9 * weight
      );
      itemSignalBoost.set(
        sig.suggestionKey,
        (itemSignalBoost.get(sig.suggestionKey) ?? 0) + (sig.signal === 'completed' ? -6 : 8) * weight
      );
    } else if (sig.signal === 'skipped') {
      skippedCount++;
      categoryAffinity.set(
        sig.category,
        (categoryAffinity.get(sig.category) ?? 0) - 5 * weight
      );
      itemSignalBoost.set(
        sig.suggestionKey,
        (itemSignalBoost.get(sig.suggestionKey) ?? 0) - 22 * weight
      );
    }
  }

  for (const skippedId of input.sessionSkippedIds ?? []) {
    itemSignalBoost.set(skippedId, (itemSignalBoost.get(skippedId) ?? 0) - 45);
  }

  const interestSet = new Set(
    [
      ...(input.selectedGroup?.sharedInterests ?? []),
      ...(input.selectedGroup?.memberInterests ?? []),
    ].map((i) => i.toLowerCase())
  );

  const savedIdeaTokens = (input.selectedGroup?.savedIdeaTitles ?? []).map((t) =>
    t.toLowerCase()
  );
  const completedTitleSet = new Set(
    (input.completedHistoryTitles ?? []).map((t) => t.toLowerCase())
  );

  return {
    categoryAffinity,
    itemSignalBoost,
    interestSet,
    savedIdeaTokens,
    completedTitleSet,
    positiveCount,
    skippedCount,
  };
}

export function buildAdaptiveSummary(input: GroupDecideInput): string {
  const { categoryAffinity, interestSet, positiveCount, skippedCount } = buildAdaptiveMaps(input);
  const topCategories = Array.from(categoryAffinity.entries())
    .filter(([, score]) => score > 0)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([cat]) => cat);

  const groupLabel = input.selectedGroup ? input.selectedGroup.name : 'this hangout';
  if (positiveCount === 0 && skippedCount === 0 && interestSet.size === 0) {
    return `Adaptive engine ready for ${groupLabel} · Picks learn as your crew votes or skips`;
  }

  const parts: string[] = [`Adapted for ${groupLabel}`];
  if (topCategories.length > 0) {
    parts.push(`Boosts ${topCategories.join(' & ')}`);
  } else if (input.selectedGroup && input.selectedGroup.sharedInterests.length > 0) {
    parts.push(`Tuned to ${input.selectedGroup.sharedInterests.slice(0, 2).join(' · ')}`);
  }
  if (skippedCount > 0) {
    parts.push(`Rotated past ${skippedCount} skipped`);
  }
  return parts.join(' · ');
}

function deterministicSalt(seed: number, itemId: string): number {
  let hash = seed * 2654435761;
  for (let i = 0; i < itemId.length; i++) {
    hash = (hash * 31 + itemId.charCodeAt(i)) | 0;
  }
  return Math.abs(hash) % 19;
}

function scoreMoodCompatibility(
  itemMoodTags: string[],
  itemCategory: string,
  activeEntries: Array<{ name: string; mood: string }>
): {
  points: number;
  matchedPeople: string[];
  matchedMoods: string[];
} {
  let points = 0;
  const matchedPeople: string[] = [];
  const matchedMoodSet = new Set<string>();
  const lowerCat = itemCategory.toLowerCase();

  for (const entry of activeEntries) {
    const moodKey = entry.mood.trim().toLowerCase();
    if (moodKey === 'surprise') {
      const spicy =
        itemMoodTags.includes('outgoing') ||
        itemMoodTags.includes('bored') ||
        itemMoodTags.includes('spontaneous') ||
        itemMoodTags.includes('adventurous');
      points += spicy ? 22 : 16;
      matchedPeople.push(entry.name);
      matchedMoodSet.add('surprise');
      continue;
    }

    if (itemMoodTags.includes(moodKey)) {
      points += 34;
      matchedPeople.push(entry.name);
      matchedMoodSet.add(moodKey);
      continue;
    }

    // Synonym + semantic bridge matching across all 12 moods
    const synonyms = expandMoodSynonyms(moodKey);
    const hasSynonymHit = synonyms.some((syn) => itemMoodTags.includes(syn));
    const hasCategoryBridge =
      (moodKey === 'productive' && (lowerCat === 'cafes' || lowerCat === 'music & arts')) ||
      (moodKey === 'competitive' && (lowerCat === 'sports' || lowerCat === 'gaming' || lowerCat === 'games')) ||
      (moodKey === 'hungry' && lowerCat === 'food') ||
      (moodKey === 'romantic' && (lowerCat === 'cafes' || lowerCat === 'outdoors & travel' || lowerCat === 'movies'));

    if (hasSynonymHit || hasCategoryBridge) {
      points += 22;
      matchedPeople.push(entry.name);
      matchedMoodSet.add(moodKey);
    }
  }

  // Disagreement reconciliation bonus: reward bridge plans that satisfy multiple distinct member moods
  const distinctInputMoods = new Set(activeEntries.map((e) => e.mood.trim().toLowerCase()));
  if (distinctInputMoods.size > 1 && matchedMoodSet.size > 1) {
    points += matchedMoodSet.size * 18;
  }

  return {
    points,
    matchedPeople: Array.from(new Set(matchedPeople)),
    matchedMoods: Array.from(matchedMoodSet),
  };
}

export function decideForGroupNow(
  input: GroupDecideInput,
  liveActivities: ActivitySummary[] = [],
  suggestions: CuratedSuggestion[] = ALL_DECIDE_SUGGESTIONS
): DecideRecommendation[] {
  const activeMoodEntries: Array<{ name: string; mood: string }> =
    input.moodMode === 'individual' && input.personMoods.length > 0
      ? input.personMoods.map((p) => ({ name: p.name.trim() || 'Friend', mood: p.mood }))
      : [{ name: 'Group', mood: input.collectiveMood }];

  const moodCounts = new Map<string, number>();
  for (const entry of activeMoodEntries) {
    moodCounts.set(entry.mood, (moodCounts.get(entry.mood) ?? 0) + 1);
  }

  const resolvedTravelScope: TravelScope = !input.allowOffCampus
    ? 'campus_only'
    : input.travelScope ?? 'any';

  const groupSize = Math.max(
    2,
    input.groupSize ??
      input.selectedGroup?.memberCount ??
      Math.max(2, activeMoodEntries.length)
  );
  const {
    categoryAffinity,
    itemSignalBoost,
    interestSet,
    savedIdeaTokens,
    completedTitleSet,
  } = buildAdaptiveMaps(input);

  const candidates: DecideRecommendation[] = [];

  for (const item of suggestions) {
    const itemTravelScope = inferTravelScope(
      item.locationPreference,
      item.isOffCampus,
      item.travelScope
    );

    if (!input.allowOffCampus && item.isOffCampus) {
      continue;
    }
    if (resolvedTravelScope === 'campus_only' && item.isOffCampus) {
      continue;
    }
    if (resolvedTravelScope === 'sonipat_nearby' && itemTravelScope === 'delhi_ncr') {
      continue;
    }

    if (input.budgetCap !== null && item.estimatedBudget > input.budgetCap) {
      continue;
    }

    const durationMinutes = item.durationMinutes ?? (item.isOffCampus ? 105 : 55);
    if (
      input.durationMaxMinutes !== undefined &&
      input.durationMaxMinutes !== null &&
      durationMinutes > input.durationMaxMinutes
    ) {
      continue;
    }

    const itemSetting: 'indoor' | 'outdoor' | 'both' = item.indoorOrOutdoor ?? 'both';
    if (
      input.indoorOutdoor &&
      input.indoorOutdoor !== 'any' &&
      itemSetting !== 'both' &&
      itemSetting !== input.indoorOutdoor
    ) {
      continue;
    }

    const timeFits = item.suitableTimeSlots.includes(input.timeSlot);
    if (!timeFits) {
      continue;
    }

    let score = 20;
    const { points: moodPoints, matchedPeople, matchedMoods } = scoreMoodCompatibility(
      item.moodTags,
      item.category,
      activeMoodEntries
    );
    score += moodPoints;

    if (item.suggestedTimeSlot === input.timeSlot) {
      score += 12;
    }
    if (groupSize >= item.minGroupSize && groupSize <= item.maxGroupSize) {
      score += 10;
    } else if (groupSize > item.maxGroupSize) {
      score -= 8;
    }

    if (
      input.indoorOutdoor &&
      input.indoorOutdoor !== 'any' &&
      itemSetting === input.indoorOutdoor
    ) {
      score += 8;
    }

    const itemEnergy: 'low' | 'medium' | 'high' = item.energyLevel ?? 'medium';
    if (input.energyPreference && input.energyPreference !== 'any') {
      if (itemEnergy === input.energyPreference) {
        score += 15;
      } else if (
        (input.energyPreference === 'low' && itemEnergy === 'high') ||
        (input.energyPreference === 'high' && itemEnergy === 'low')
      ) {
        score -= 10;
      }
    }

    if (
      input.allowOffCampus &&
      item.isOffCampus &&
      (moodCounts.has('outgoing') || moodCounts.has('explore') || moodCounts.has('adventurous'))
    ) {
      score += 10;
    }

    let adaptiveBadge: string | undefined;
    const itemCatAffinity = categoryAffinity.get(item.category) ?? 0;
    const itemDirectBoost = itemSignalBoost.get(item.id) ?? 0;
    score += itemCatAffinity + itemDirectBoost;

    const matchesGroupInterest =
      interestSet.has(item.category.toLowerCase()) ||
      item.relatedInterests.some((ri) => interestSet.has(ri.toLowerCase()));
    if (matchesGroupInterest) {
      score += 16;
      adaptiveBadge = input.selectedGroup
        ? `Matches ${input.selectedGroup.name}`
        : 'Matches group taste';
    }

    const matchesSavedIdea = savedIdeaTokens.some(
      (tok) =>
        item.title.toLowerCase().includes(tok) ||
        tok.includes(item.category.toLowerCase())
    );
    if (matchesSavedIdea) {
      score += 14;
      adaptiveBadge = 'From group saved ideas';
    }

    const matchesUserInterest = (input.userInterests ?? []).some(
      (ui) =>
        ui.toLowerCase() === item.category.toLowerCase() ||
        item.relatedInterests.some((ri) => ri.toLowerCase().includes(ui.toLowerCase()))
    );
    if (matchesUserInterest) {
      score += 10;
    }

    if (completedTitleSet.has(item.title.toLowerCase())) {
      score -= 18;
    } else if (itemCatAffinity >= 12 && !adaptiveBadge) {
      adaptiveBadge = 'Crew favourite · Fresh spot';
    }

    const hasPersonalSeed = typeof input.userId === 'number' || (input.shuffleOffset ?? 0) > 0;
    if (hasPersonalSeed) {
      const seed =
        (input.userId ?? 7) * 131 +
        (input.selectedGroup?.id ?? 0) * 37 +
        (input.shuffleOffset ?? 0) * 53;
      score += deterministicSalt(seed, item.id);
    } else if (item.id.startsWith('curated-')) {
      score += 10;
    }

    let reasonSummary = '';
    if (input.moodMode === 'individual' && activeMoodEntries.length > 1) {
      if (matchedPeople.length === activeMoodEntries.length) {
        reasonSummary = `Fits all ${activeMoodEntries.length} moods right now`;
      } else if (matchedPeople.length > 0) {
        reasonSummary = `Matches ${matchedPeople.slice(0, 3).join(', ')}`;
      } else {
        reasonSummary = `Best compromise for ${formatTimeSlotLabel(input.timeSlot).toLowerCase()}`;
      }
    } else if (input.collectiveMood === 'surprise') {
      reasonSummary = `${formatTimeSlotLabel(input.timeSlot)} spontaneous pick`;
    } else {
      reasonSummary = `Fits ${formatMoodLabel(input.collectiveMood).toLowerCase()} vibe · ${
        item.isOffCampus ? 'Off-campus' : 'On campus'
      }`;
    }

    const moodFitBreakdown =
      matchedMoods.length > 0
        ? `Matches ${matchedMoods.map(formatMoodLabel).join(' + ')}${
            activeMoodEntries.length > 1
              ? ` (${matchedPeople.length}/${activeMoodEntries.length} squad members)`
              : ''
          }`
        : `Balanced ${formatTimeSlotLabel(input.timeSlot).toLowerCase()} option (${itemSetting})`;

    const funKit = item.funKit ?? buildFallbackFunKit(item.category, item.locationPreference);
    const requiresBooking = Boolean(item.requiresBooking);
    const requiresTransport = item.requiresTransport ?? item.isOffCampus;
    const immediateFeasibilityLabel = requiresBooking
      ? 'Book / reserve slot'
      : requiresTransport
      ? 'Hop shuttle or split cab'
      : 'Walk in now · No booking needed';

    candidates.push({
      id: item.id,
      source: 'curated',
      title: item.title,
      description: item.description,
      category: item.category,
      estimatedBudget: item.estimatedBudget,
      location: item.locationPreference,
      isOffCampus: item.isOffCampus,
      timeLabel: item.suggestedTimeLabel,
      imageUrl: item.imageUrl,
      score,
      reasonSummary,
      adaptiveBadge,
      funKit,
      curatedTemplate: item,
      durationLabel: item.durationLabel ?? formatDurationLabel(durationMinutes),
      durationMinutes,
      minGroupSize: item.minGroupSize,
      maxGroupSize: item.maxGroupSize,
      energyLevel: itemEnergy,
      indoorOrOutdoor: itemSetting,
      travelScope: itemTravelScope,
      requiresBooking,
      requiresTransport,
      immediateFeasibilityLabel,
      matchedMembers: matchedPeople,
      moodFitBreakdown,
      practicalInstructions: funKit.ashokaSpotDetail,
    });
  }

  for (const act of liveActivities) {
    if (act.status !== 'upcoming') continue;
    const offCampus = isLikelyOffCampusLocation(act.location, act.isOffCampus);
    const actScope = inferTravelScope(act.location, offCampus);
    if (!input.allowOffCampus && offCampus) continue;
    if (resolvedTravelScope === 'campus_only' && offCampus) continue;
    if (resolvedTravelScope === 'sonipat_nearby' && actScope === 'delhi_ncr') continue;
    if (input.budgetCap !== null && act.budgetPerPerson > input.budgetCap) continue;
    if (act.timeSlot !== input.timeSlot) continue;

    let score = 26;
    if (input.selectedGroup && act.groupId === input.selectedGroup.id) {
      score += 24;
    }
    const { points: moodPoints, matchedPeople, matchedMoods } = scoreMoodCompatibility(
      act.moodTags,
      act.category,
      activeMoodEntries
    );
    score += moodPoints;

    const catBoost = categoryAffinity.get(act.category) ?? 0;
    const skipBoost = itemSignalBoost.get(`live-${act.id}`) ?? 0;
    score += catBoost + skipBoost;

    const openSeats = Math.max(0, act.maxParticipants - act.participantCount);
    if (openSeats <= 0) continue;

    const funKit = act.funKit ?? buildFallbackFunKit(act.category, act.location);

    candidates.push({
      id: `live-${act.id}`,
      source: 'live',
      liveActivityId: act.id,
      title: act.title,
      description: act.description,
      category: act.category,
      estimatedBudget: act.budgetPerPerson,
      location: act.location,
      isOffCampus: offCampus,
      timeLabel: `${act.date} · ${act.time}`,
      imageUrl: act.imageUrl,
      score,
      reasonSummary:
        matchedPeople.length > 0
          ? `Happening live · ${openSeats} spots left`
          : `Live Ashoka plan · ${openSeats} spots left`,
      adaptiveBadge:
        input.selectedGroup && act.groupId === input.selectedGroup.id
          ? `${input.selectedGroup.name} plan`
          : undefined,
      funKit,
      durationLabel: '60–90 mins',
      durationMinutes: 75,
      minGroupSize: 2,
      maxGroupSize: act.maxParticipants,
      energyLevel: act.category === 'Sports' ? 'high' : 'medium',
      indoorOrOutdoor: 'both',
      travelScope: actScope,
      requiresBooking: false,
      requiresTransport: offCampus,
      immediateFeasibilityLabel: `Join live squad · ${openSeats} spots open`,
      matchedMembers: matchedPeople,
      moodFitBreakdown:
        matchedMoods.length > 0
          ? `Live plan fitting ${matchedMoods.map(formatMoodLabel).join(' + ')}`
          : 'Open campus plan ready to join',
      practicalInstructions: funKit.ashokaSpotDetail,
    });
  }

  candidates.sort((a, b) => b.score - a.score || a.estimatedBudget - b.estimatedBudget);

  const TARGET_COUNT = 6;
  if (candidates.length <= TARGET_COUNT) {
    return candidates;
  }

  const topPool = candidates.slice(0, Math.min(60, candidates.length));
  const offset = Math.max(0, input.shuffleOffset ?? 0);
  const rotatedPool = [
    ...topPool.slice(offset % topPool.length),
    ...topPool.slice(0, offset % topPool.length),
  ];

  const picked: DecideRecommendation[] = [];
  const usedCategories = new Map<string, number>();
  const usedLocations = new Set<string>();
  const usedImages = new Set<string>();
  const usedTitleStems = new Set<string>();

  const getStem = (title: string) => title.split(' at ')[0].split(' — ')[0].trim().toLowerCase();
  const getLocKey = (loc: string) => loc.split('(')[0].split(',')[0].trim().toLowerCase();

  const canAdd = (
    cand: DecideRecommendation,
    maxPerCategory: number,
    requireUniqueMediaAndStem: boolean
  ): boolean => {
    if (picked.some((p) => p.id === cand.id)) return false;
    if (maxPerCategory > 0) {
      const catCount = usedCategories.get(cand.category) ?? 0;
      if (catCount >= maxPerCategory) return false;
    }
    if (requireUniqueMediaAndStem) {
      const locKey = getLocKey(cand.location);
      const stem = getStem(cand.title);
      if (usedLocations.has(locKey) || usedTitleStems.has(stem)) return false;
      if (cand.imageUrl && usedImages.has(cand.imageUrl)) return false;
    }
    return true;
  };

  const pushCand = (cand: DecideRecommendation) => {
    picked.push(cand);
    usedCategories.set(cand.category, (usedCategories.get(cand.category) ?? 0) + 1);
    usedLocations.add(getLocKey(cand.location));
    usedTitleStems.add(getStem(cand.title));
    if (cand.imageUrl) usedImages.add(cand.imageUrl);
  };

  if (input.allowOffCampus && resolvedTravelScope !== 'campus_only') {
    const offCampusPool = rotatedPool.filter((c) => c.isOffCampus);
    for (const cand of offCampusPool) {
      if (picked.length >= 2) break;
      if (canAdd(cand, 1, true)) {
        pushCand(cand);
      }
    }
  }

  for (const cand of rotatedPool) {
    if (picked.length >= TARGET_COUNT) break;
    if (canAdd(cand, 1, true)) {
      pushCand(cand);
    }
  }

  if (picked.length < TARGET_COUNT) {
    for (const cand of candidates) {
      if (picked.length >= TARGET_COUNT) break;
      if (canAdd(cand, 2, true)) {
        pushCand(cand);
      }
    }
  }

  if (picked.length < TARGET_COUNT) {
    for (const cand of candidates) {
      if (picked.length >= TARGET_COUNT) break;
      if (canAdd(cand, 0, false)) {
        pushCand(cand);
      }
    }
  }

  return picked.sort((a, b) => b.score - a.score);
}

export function filterSoloActivities(
  activities: ActivitySummary[],
  tab: SoloFilterTab
): ActivitySummary[] {
  const openUpcoming = activities.filter(
    (act) =>
      (isActivityUpcoming(act) || act.status === 'ongoing') &&
      (act.openToNewPeople || act.visibility !== 'friends_only')
  );

  if (tab === 'sports') {
    return openUpcoming.filter(
      (a) => a.activityType === 'sports' || a.category === 'Sports'
    );
  }
  if (tab === 'workshops') {
    return openUpcoming.filter(
      (a) =>
        a.activityType === 'event' ||
        a.category === 'Music & Arts' ||
        a.title.toLowerCase().includes('workshop')
    );
  }
  if (tab === 'open_groups') {
    return openUpcoming.filter((a) => a.groupId !== null && a.openToNewPeople);
  }
  return openUpcoming;
}

export interface DicePickResult<T> {
  face: number;
  index: number;
  item: T;
}

export function pickRandomDiceOutcome<T>(
  items: T[],
  randomFn: () => number = Math.random
): DicePickResult<T> | null {
  if (items.length === 0) return null;
  const maxChoices = Math.min(items.length, 6);
  const raw = randomFn();
  const clamped = Number.isFinite(raw) ? Math.min(0.999999, Math.max(0, raw)) : 0;
  const index = Math.floor(clamped * maxChoices);
  return {
    face: index + 1,
    index,
    item: items[index],
  };
}

export interface VoteTallyEntry {
  key: string;
  votes: number;
  voters: string[];
}

export interface VoteTallySummary {
  tallies: Record<string, VoteTallyEntry>;
  leaderKey: string | null;
  leaderVotes: number;
  isTie: boolean;
  totalVotes: number;
}

export function tallyDecideSessionVotes(
  shortlist: Pick<DecideSessionOptionItem, 'key'>[],
  responses: Array<{ name?: string; userName?: string; votedOptionKey: string | null }>
): VoteTallySummary {
  const tallies: Record<string, VoteTallyEntry> = {};
  for (const item of shortlist) {
    tallies[item.key] = { key: item.key, votes: 0, voters: [] };
  }

  let totalVotes = 0;
  for (const resp of responses) {
    if (!resp.votedOptionKey || !tallies[resp.votedOptionKey]) continue;
    tallies[resp.votedOptionKey].votes += 1;
    tallies[resp.votedOptionKey].voters.push(resp.name ?? resp.userName ?? 'Member');
    totalVotes += 1;
  }

  const ranked = Object.values(tallies).sort((a, b) => b.votes - a.votes);
  const leader = ranked[0];
  const runnerUp = ranked[1];
  const hasLeader = Boolean(leader && leader.votes > 0);
  const isTie = Boolean(hasLeader && runnerUp && runnerUp.votes === leader.votes);

  return {
    tallies,
    leaderKey: hasLeader ? leader.key : null,
    leaderVotes: hasLeader ? leader.votes : 0,
    isTie,
    totalVotes,
  };
}

export interface EliminationRoundState<T extends { key?: string; id?: string }> {
  remaining: T[];
  eliminated: T[];
  winner: T | null;
}

export function applyEliminationVoteStep<T extends { key?: string; id?: string }>(
  items: T[],
  eliminatedKeys: string[]
): EliminationRoundState<T> {
  const elimSet = new Set(eliminatedKeys);
  const remaining: T[] = [];
  const eliminated: T[] = [];

  for (const item of items) {
    const itemKey = item.key ?? item.id ?? '';
    if (elimSet.has(itemKey) && remaining.length + (items.length - eliminated.length) > 1) {
      eliminated.push(item);
    } else {
      remaining.push(item);
    }
  }

  if (remaining.length === 0 && items.length > 0) {
    const last = eliminated.pop()!;
    remaining.push(last);
  }

  return {
    remaining,
    eliminated,
    winner: remaining.length === 1 ? remaining[0] : null,
  };
}

export function pickWeightedSpinOutcome<T>(
  items: T[],
  randomFn: () => number = Math.random
): DicePickResult<T> | null {
  return pickRandomDiceOutcome(items, randomFn);
}
