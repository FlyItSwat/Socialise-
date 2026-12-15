import type {
  ActivitySummary,
  CampusConfessionItem,
  DailyMoodPeerItem,
  DailyVibeType,
  PartnerCategory,
  PartnerRequestItem,
  VibeActivitySuggestion,
  WeeklyHighlightsSummary,
} from '../types.ts';
import { isActivityUpcoming } from './scheduleExperience.ts';

export interface VibeDefinition {
  id: DailyVibeType;
  label: DailyVibeType;
  emoji: string;
  tagline: string;
  searchTags: string[];
  partnerCategories: PartnerCategory[];
  defaultActionLabel: string;
}

export const DAILY_VIBES: VibeDefinition[] = [
  {
    id: 'Bored',
    label: 'Bored',
    emoji: '🥱',
    tagline: 'Break the scroll — quick games, walks, or spontaneous plans',
    searchTags: ['bored', 'gaming', 'outgoing', 'surprise', 'chill'],
    partnerCategories: ['gaming', 'badminton', 'other'],
    defaultActionLabel: 'Start spontaneous plan',
  },
  {
    id: 'Hungry',
    label: 'Hungry',
    emoji: '🍔',
    tagline: 'Corner cafes, night markets, or spontaneous dessert runs nearby',
    searchTags: ['hungry', 'food', 'cafes'],
    partnerCategories: ['eating'],
    defaultActionLabel: 'Launch food run',
  },
  {
    id: 'Adventurous',
    label: 'Adventurous',
    emoji: '🧭',
    tagline: 'Day trips, late-night walks, or spontaneous detours nearby',
    searchTags: ['adventurous', 'outgoing', 'outdoors', 'travel'],
    partnerCategories: ['football', 'other'],
    defaultActionLabel: 'Plan a detour',
  },
  {
    id: 'Social',
    label: 'Social',
    emoji: '🗣️',
    tagline: 'Down to yap, acoustic park hangs, or join an open table',
    searchTags: ['social', 'outgoing', 'music', 'cafes'],
    partnerCategories: ['eating', 'gaming', 'other'],
    defaultActionLabel: 'Host open hangout',
  },
  {
    id: 'Lazy',
    label: 'Lazy',
    emoji: '🛋️',
    tagline: 'Low-effort iced coffee, sunset park chill, or movie night',
    searchTags: ['chill', 'lazy', 'movies', 'cafes'],
    partnerCategories: ['eating', 'studying', 'other'],
    defaultActionLabel: 'Start chill hangout',
  },
  {
    id: 'Competitive',
    label: 'Competitive',
    emoji: '⚡',
    tagline: 'Floodlight turf 5v5, gym PRs, badminton ladder, or Catan',
    searchTags: ['sporty', 'competitive', 'sports', 'fitness', 'gaming'],
    partnerCategories: ['football', 'gym', 'badminton', 'gaming'],
    defaultActionLabel: 'Find a match',
  },
  {
    id: 'Want to meet people',
    label: 'Want to meet people',
    emoji: '👋',
    tagline: 'Open mixers, co-study tables, and welcoming local circles',
    searchTags: ['social', 'want to meet people', 'cafes', 'studying', 'outgoing'],
    partnerCategories: ['studying', 'eating', 'badminton', 'other'],
    defaultActionLabel: 'Open table plan',
  },
];

export const PARTNER_CATEGORIES: Array<{
  id: PartnerCategory | 'all';
  label: string;
  emoji: string;
  defaultSpot: string;
}> = [
  { id: 'all', label: 'All', emoji: '✨', defaultSpot: 'Nearby' },
  { id: 'gym', label: 'Gym', emoji: '🏋️', defaultSpot: 'Local Fitness Studio' },
  { id: 'football', label: 'Football', emoji: '⚽', defaultSpot: 'Floodlight Turf 2' },
  { id: 'studying', label: 'Studying', emoji: '📚', defaultSpot: 'Quiet Study Cafe' },
  { id: 'eating', label: 'Eating', emoji: '🍽️', defaultSpot: 'Corner Cafe / Diner' },
  { id: 'badminton', label: 'Badminton', emoji: '🏸', defaultSpot: 'Indoor Badminton Court' },
  { id: 'gaming', label: 'Gaming', emoji: '🎲', defaultSpot: 'Board Game Lounge' },
  { id: 'other', label: 'Other', emoji: '🤝', defaultSpot: 'Central Plaza' },
];

export function normalizeDailyMood(mood: string | null | undefined): DailyVibeType {
  if (!mood) return 'Social';
  const trimmed = mood.trim();
  const exact = DAILY_VIBES.find((v) => v.id === trimmed);
  if (exact) return exact.id;
  const lower = trimmed.toLowerCase();
  if (lower === 'chill') return 'Lazy';
  if (lower === 'productive') return 'Want to meet people';
  if (lower === 'sporty') return 'Competitive';
  const byCase = DAILY_VIBES.find((v) => v.id.toLowerCase() === lower);
  return byCase ? byCase.id : 'Social';
}

export function getVibeDefinition(mood: DailyVibeType | string): VibeDefinition {
  const normalized = normalizeDailyMood(mood);
  return DAILY_VIBES.find((v) => v.id === normalized) ?? DAILY_VIBES[3];
}

export function filterPeersByMood(
  peers: DailyMoodPeerItem[],
  mood: DailyVibeType
): DailyMoodPeerItem[] {
  const target = normalizeDailyMood(mood);
  return peers.filter((p) => normalizeDailyMood(p.mood) === target);
}

/**
 * Privacy gate for student discovery across Home, Mood Discovery, and People.
 * - 'open': visible to everyone
 * - 'campus': visible to same-university peers or connected friends
 * - 'friends': visible ONLY to connected friends
 */
export function isPeerVisibleToViewer(params: {
  peerPrivacy: string | null | undefined;
  sameUniversity: boolean;
  isConnected: boolean;
}): boolean {
  const privacy = params.peerPrivacy || 'campus';
  if (privacy === 'friends') {
    return params.isConnected;
  }
  if (privacy === 'campus') {
    return params.sameUniversity || params.isConnected;
  }
  return true;
}

export function isConfessionVisibleToUser(
  confession: Pick<CampusConfessionItem, 'targetUserId' | 'isMine'>,
  viewerUserId: number,
  scope: 'public' | 'for_me' | 'sent_private'
): boolean {
  if (scope === 'public') {
    return confession.targetUserId === null;
  }
  if (scope === 'for_me') {
    return confession.targetUserId === viewerUserId;
  }
  return confession.isMine && confession.targetUserId !== null;
}

export function getPartnerSpotStatus(
  req: Pick<PartnerRequestItem, 'spotsTaken' | 'spotsTotal' | 'status'>
): {
  spotsRemaining: number;
  isFull: boolean;
  label: string;
} {
  const remaining = Math.max(0, req.spotsTotal - req.spotsTaken);
  const isFull = remaining === 0 || req.status === 'matched';
  return {
    spotsRemaining: remaining,
    isFull,
    label: isFull
      ? 'Matched'
      : remaining === 1
      ? '1 spot open'
      : `${remaining} spots open`,
  };
}

export function formatRelativeTimeShort(isoDate: string): string {
  const diffMs = Math.max(0, Date.now() - new Date(isoDate).getTime());
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export type MoodDeckCard =
  | {
      deckId: string;
      kind: 'plan';
      activity: ActivitySummary;
      matchReason: string;
    }
  | {
      deckId: string;
      kind: 'person';
      peer: DailyMoodPeerItem;
      matchReason: string;
    }
  | {
      deckId: string;
      kind: 'partner';
      partnerRequest: PartnerRequestItem;
      matchReason: string;
    }
  | {
      deckId: string;
      kind: 'idea';
      suggestion: VibeActivitySuggestion;
      matchReason: string;
    };

/**
 * Interleaves real live plans, mood-matched peers, open partner requests, and
 * curated 1-tap launch ideas so the swipeable mood deck is never empty and
 * keeps real plans + real people at the front.
 */
export function buildMoodDiscoveryDeck(params: {
  mood: DailyVibeType;
  plans: ActivitySummary[];
  peers: DailyMoodPeerItem[];
  partnerRequests: PartnerRequestItem[];
  suggestions: VibeActivitySuggestion[];
}): MoodDeckCard[] {
  const def = getVibeDefinition(params.mood);
  const tagSet = new Set(def.searchTags.map((t) => t.toLowerCase()));

  const scoredPlans = params.plans
    .filter((a) => a.status === 'ongoing' || isActivityUpcoming(a))
    .map((a) => {
      const cat = a.category.toLowerCase();
      const moodMatches = a.moodTags.some((m) => tagSet.has(m.toLowerCase()));
      const catMatches = tagSet.has(cat);
      const isLive = a.status === 'ongoing';
      const score = (isLive ? 25 : 10) + (moodMatches ? 20 : 0) + (catMatches ? 12 : 0);
      return { activity: a, score, isLive, moodMatches };
    })
    .filter((x) => x.score >= 20 || params.mood === 'Bored' || params.mood === 'Social' || params.mood === 'Want to meet people')
    .sort((a, b) => b.score - a.score);

  const matchingPeers = filterPeersByMood(params.peers, params.mood);
  const fallbackPeers =
    matchingPeers.length > 0 ? matchingPeers : params.peers.slice(0, 3);

  const matchingPartners = params.partnerRequests
    .filter((r) => r.status === 'open')
    .filter((r) => def.partnerCategories.includes(r.activityCategory));

  const deck: MoodDeckCard[] = [];
  const maxLen = Math.max(
    scoredPlans.length,
    fallbackPeers.length,
    matchingPartners.length,
    params.suggestions.length
  );

  for (let i = 0; i < maxLen; i++) {
    const planEntry = scoredPlans[i];
    if (planEntry) {
      deck.push({
        deckId: `plan-${planEntry.activity.id}`,
        kind: 'plan',
        activity: planEntry.activity,
        matchReason: planEntry.isLive
          ? `Happening right now · ${planEntry.activity.participantCount} going`
          : `Live plan matching ${def.label}`,
      });
    }

    const sugg = params.suggestions[i];
    if (sugg) {
      deck.push({
        deckId: `idea-${sugg.id}`,
        kind: 'idea',
        suggestion: sugg,
        matchReason: `Spontaneous ${def.label.toLowerCase()} idea · Launch in 1 tap`,
      });
    }

    const peer = fallbackPeers[i];
    if (peer) {
      const sameMood = normalizeDailyMood(peer.mood) === params.mood;
      deck.push({
        deckId: `person-${peer.userId}`,
        kind: 'person',
        peer,
        matchReason: sameMood
          ? `Also feeling ${def.label} today`
          : `Active today · ${peer.mood}`,
      });
    }

    const partner = matchingPartners[i];
    if (partner) {
      deck.push({
        deckId: `partner-${partner.id}`,
        kind: 'partner',
        partnerRequest: partner,
        matchReason: `Looking for a ${partner.activityCategory} partner`,
      });
    }
  }

  return deck;
}

export const DAILY_CAMPUS_QUESTIONS: Array<{ key: string; question: string }> = [
  {
    key: 'q-late-night-tuck',
    question: "What's your undefeated 11:30 PM comfort food order with friends?",
  },
  {
    key: 'q-underrated-spot',
    question: 'Most underrated spot nearby to chill or reset during the day?',
  },
  {
    key: 'q-weekend-reset',
    question: 'Ideal zero-deadline Saturday: highway drive, floodlight turf, or cozy movie night?',
  },
  {
    key: 'q-first-week-tip',
    question: 'One unwritten local hangout tip you wish you knew earlier?',
  },
  {
    key: 'q-coffee-vs-chai',
    question: 'Iced pour-over at a quiet cafe or cutting spiced tea at a street stall?',
  },
  {
    key: 'q-campus-soundtrack',
    question: 'Which song instantly sets the mood for a sunset walk with friends?',
  },
  {
    key: 'q-spontaneous-yes',
    question: 'What kind of hangout message makes you drop everything and say "I’m in"?',
  },
];

export function getDailyCampusQuestionForDate(dateStr: string): { key: string; question: string } {
  const parts = dateStr.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) {
    return DAILY_CAMPUS_QUESTIONS[0];
  }
  const dayIndex = Math.floor(Date.UTC(parts[0], parts[1] - 1, parts[2]) / 86400000);
  const idx = ((dayIndex % DAILY_CAMPUS_QUESTIONS.length) + DAILY_CAMPUS_QUESTIONS.length) % DAILY_CAMPUS_QUESTIONS.length;
  return DAILY_CAMPUS_QUESTIONS[idx];
}

export interface CampusChallengeDefinition {
  key: string;
  title: string;
  description: string;
  spot: string;
  category: string;
}

export const CAMPUS_CHALLENGES: CampusChallengeDefinition[] = [
  {
    key: 'midnight-tuck-run',
    title: 'Midnight Snack & Coffee Run',
    description: 'Rally 3+ friends after 10 PM for iced coffee, noodles, or flatbreads.',
    spot: '24/7 Corner Cafe',
    category: 'Food',
  },
  {
    key: 'floodlight-turf-5v5',
    title: 'Floodlight Turf 5v5',
    description: 'Organise or join an evening turf rotation with at least one new face.',
    spot: 'Floodlight Turf Arena',
    category: 'Sports',
  },
  {
    key: 'sunset-lawn-jam',
    title: 'Sunset Acoustic / Card Session',
    description: 'Bring Uno, Codenames, or a guitar to the nearest park before dinner.',
    spot: 'Central Park Lawn',
    category: 'Social',
  },
  {
    key: 'pomodoro-library-pack',
    title: '2-Hour Co-Work Focus Pack',
    description: 'Find a study buddy and knock out work together with zero phone scrolling.',
    spot: 'Quiet Work Cafe',
    category: 'Study',
  },
];

/**
 * Strictly computes truthful weekly highlights from real database aggregates.
 * Never fabricates activity counts.
 */
export function computeWeeklySocialHighlights(input: {
  plansCreatedThisWeek: number;
  activeParticipantsThisWeek: number;
  spotCounts: Array<{ location: string; count: number }>;
  hotTakeVotesThisWeek: number;
  pollVotesThisWeek: number;
  challengesCompletedThisWeek: number;
  moodCheckinsToday: number;
}): WeeklyHighlightsSummary {
  const sortedSpots = [...input.spotCounts]
    .filter((s) => s.location.trim().length > 0 && s.count > 0)
    .sort((a, b) => b.count - a.count);

  const totalSignals =
    input.plansCreatedThisWeek +
    input.hotTakeVotesThisWeek +
    input.pollVotesThisWeek +
    input.challengesCompletedThisWeek +
    input.moodCheckinsToday;

  return {
    plansCreatedThisWeek: input.plansCreatedThisWeek,
    activeParticipantsThisWeek: input.activeParticipantsThisWeek,
    topCampusSpot: sortedSpots[0]?.location ?? null,
    hotTakeVotesThisWeek: input.hotTakeVotesThisWeek,
    pollVotesThisWeek: input.pollVotesThisWeek,
    challengesCompletedThisWeek: input.challengesCompletedThisWeek,
    moodCheckinsToday: input.moodCheckinsToday,
    hasRealActivity: totalSignals > 0,
  };
}

export type MealCallType = 'breakfast' | 'lunch' | 'snacks' | 'dinner' | 'maggi';

export interface MealCallContext {
  mealType: MealCallType;
  label: string;
  shortLabel: string;
  emoji: string;
  buttonLabel: string;
  defaultSpot: string;
  defaultMessage: string;
  quickTimes: string[];
  suggestedSpots: string[];
}

export const MEAL_CALL_PRESETS: MealCallContext[] = [
  {
    mealType: 'breakfast',
    label: 'Breakfast',
    shortLabel: 'Breakfast',
    emoji: '☕',
    buttonLabel: 'Call group for Breakfast',
    defaultSpot: 'Corner Espresso Bar',
    defaultMessage: "Heading for breakfast — who's joining?",
    quickTimes: ['Right now', 'In 10 mins', 'In 15 mins', 'In 30 mins'],
    suggestedSpots: ['Corner Espresso Bar', 'Neighborhood Bakery', 'All-Day Diner'],
  },
  {
    mealType: 'lunch',
    label: 'Lunch',
    shortLabel: 'Lunch',
    emoji: '🍛',
    buttonLabel: 'Call group for Lunch',
    defaultSpot: 'Central Food Court',
    defaultMessage: 'Going for lunch — meet up nearby?',
    quickTimes: ['Right now', 'In 10 mins', 'In 15 mins', 'In 30 mins'],
    suggestedSpots: ['Central Food Court', 'Neighborhood Diner', 'Bistro Table', 'Corner Cafe'],
  },
  {
    mealType: 'snacks',
    label: 'Coffee & Snacks',
    shortLabel: 'Snacks',
    emoji: '🫖',
    buttonLabel: 'Call group for Snacks',
    defaultSpot: 'Corner Cafe',
    defaultMessage: 'Evening coffee & snacks break — anyone down?',
    quickTimes: ['Right now', 'In 10 mins', 'In 15 mins', 'In 30 mins'],
    suggestedSpots: ['Corner Cafe', 'Tea & Bun Stall', 'Espresso Bar', 'Bakery Counter'],
  },
  {
    mealType: 'dinner',
    label: 'Dinner',
    shortLabel: 'Dinner',
    emoji: '🍽️',
    buttonLabel: 'Call group for Dinner',
    defaultSpot: 'Downtown Diner',
    defaultMessage: 'Heading for dinner soon — grab a table together?',
    quickTimes: ['Right now', 'In 10 mins', 'In 15 mins', 'In 30 mins'],
    suggestedSpots: ['Downtown Diner', 'Street Food Square', 'Rooftop Grill', 'Corner Cafe'],
  },
  {
    mealType: 'maggi',
    label: 'Late-Night Bites',
    shortLabel: 'Late Bites',
    emoji: '🍜',
    buttonLabel: 'Call group for Late Bites',
    defaultSpot: 'Late-Night Street Stall',
    defaultMessage: "Midnight noodles & cold coffee run — who's awake?",
    quickTimes: ['Right now', 'In 10 mins', 'In 15 mins', 'In 30 mins'],
    suggestedSpots: ['Late-Night Street Stall', '24/7 Diner', 'Highway Food Truck'],
  },
];

export function getMealCallPreset(mealType: MealCallType | string): MealCallContext {
  return MEAL_CALL_PRESETS.find((m) => m.mealType === mealType) ?? MEAL_CALL_PRESETS[1];
}

export function getMealCallContext(hour: number = new Date().getHours()): MealCallContext {
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  if (h >= 6 && h < 11) return getMealCallPreset('breakfast');
  if (h >= 11 && h < 15) return getMealCallPreset('lunch');
  if (h >= 15 && h < 18) return getMealCallPreset('snacks');
  if (h >= 18 && h < 22) return getMealCallPreset('dinner');
  return getMealCallPreset('maggi');
}

