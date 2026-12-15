import type {
  GroupDecisionSignalItem,
  SpontaneousPickItem,
  UserProfile,
} from '../types.ts';
import {
  decideForGroupNow,
  getAutoTimeSlot,
  type ResolvedTimeSlot,
  type TravelScope,
} from './decideEngine.ts';

export interface ParsedSpontaneousIntent {
  mood: string;
  budgetCap: number | null;
  groupSize: number;
  travelScope: TravelScope;
  durationMaxMinutes: number | null;
  energyPreference: 'low' | 'medium' | 'high' | 'any';
  indoorOutdoor: 'indoor' | 'outdoor' | 'any';
  keywords: string[];
}

const MOOD_KEYWORDS: Array<{ mood: string; terms: string[] }> = [
  {
    mood: 'hungry',
    terms: ['hungry', 'food', 'eat', 'maggi', 'chai', 'coffee', 'snack', 'dinner', 'lunch', 'breakfast', 'dhaba', 'paratha', 'pizza', 'craving'],
  },
  {
    mood: 'energetic',
    terms: ['sport', 'football', 'turf', 'badminton', 'tennis', 'cricket', 'basketball', 'run', 'workout', 'active', 'sweat', 'gym', 'frisbee'],
  },
  {
    mood: 'competitive',
    terms: ['game', 'mafia', 'uno', 'catan', 'quiz', 'trivia', 'board', 'tournament', 'debate', 'beat', 'win'],
  },
  {
    mood: 'adventurous',
    terms: ['adventure', 'explore', 'drive', 'ride', 'trip', 'hike', 'ridge', 'murthal', 'delhi', 'escape', 'out'],
  },
  {
    mood: 'relaxed',
    terms: ['chill', 'relax', 'lazy', 'tired', 'calm', 'quiet', 'walk', 'sunset', 'music', 'acoustic', 'nap'],
  },
  {
    mood: 'productive',
    terms: ['study', 'library', 'focus', 'pomodoro', 'assignment', 'code', 'work', 'read', 'book'],
  },
  {
    mood: 'romantic',
    terms: ['date', 'romantic', 'couple', 'two of us', 'cozy', 'stargaze'],
  },
  {
    mood: 'bored',
    terms: ['bored', 'nothing to do', 'random', 'spontaneous', 'surprise', 'idk', 'anything'],
  },
];

export function parseSpontaneousPrompt(
  rawPrompt: string,
  fallbackMood: string = 'spontaneous'
): ParsedSpontaneousIntent {
  const clean = rawPrompt.trim().toLowerCase();

  // Detect group size ("4 of us", "just 2", "solo", "3 friends")
  let groupSize = 4;
  if (/\b(solo|alone|just me|myself)\b/.test(clean)) {
    groupSize = 1;
  } else if (/\b(couple|date|two of us)\b/.test(clean)) {
    groupSize = 2;
  } else {
    const numMatch = clean.match(/\b(\d{1,2})\s*(?:of us|people|friends|guys|ppl|members|buddies|crew)?\b/);
    if (numMatch) {
      const n = Number(numMatch[1]);
      if (n >= 1 && n <= 20 && !clean.includes(`₹${numMatch[1]}`) && !clean.includes(`rs ${numMatch[1]}`) && !clean.includes(`under ${numMatch[1]}`)) {
        groupSize = n;
      }
    }
  }

  // Detect budget cap ("free", "under 150", "<=200", "₹300", "cheap")
  let budgetCap: number | null = null;
  if (/\b(free|zero|0 rs|₹0|no money|broke)\b/.test(clean)) {
    budgetCap = 0;
  } else {
    const budgetMatch = clean.match(/(?:under|below|max|less than|<=|₹|rs\.?)\s*(\d{2,4})/);
    if (budgetMatch) {
      budgetCap = Number(budgetMatch[1]);
    } else if (/\b(cheap|budget|low cost|broke)\b/.test(clean)) {
      budgetCap = 150;
    }
  }

  // Detect travel scope
  let travelScope: TravelScope = 'any';
  if (/\b(on campus|campus only|hostel|mess|ac0\d|lawn|tuck|chai shai|sports block|library)\b/.test(clean)) {
    travelScope = 'campus_only';
  } else if (/\b(murthal|dhaba|nh-?44|sonipat|sukhdev|gulshan)\b/.test(clean)) {
    travelScope = 'sonipat_nearby';
  } else if (/\b(delhi|ncr|cp|hauz khas|metro|mall|city)\b/.test(clean)) {
    travelScope = 'delhi_ncr';
  }

  // Detect duration limit ("quick", "20 min", "1 hr", "break")
  let durationMaxMinutes: number | null = null;
  if (/\b(quick|fast|break|short|30\s*min|20\s*min|between class)\b/.test(clean)) {
    durationMaxMinutes = 45;
  } else if (/\b(1\s*hr|1\s*hour|60\s*min)\b/.test(clean)) {
    durationMaxMinutes = 75;
  }

  // Detect indoor/outdoor & energy
  let indoorOutdoor: 'indoor' | 'outdoor' | 'any' = 'any';
  if (/\b(indoor|inside|ac|room|pantry|library|hostel)\b/.test(clean)) {
    indoorOutdoor = 'indoor';
  } else if (/\b(outdoor|outside|lawn|turf|walk|ridge|sunset|fresh air)\b/.test(clean)) {
    indoorOutdoor = 'outdoor';
  }

  let energyPreference: 'low' | 'medium' | 'high' | 'any' = 'any';
  if (/\b(lazy|tired|exhausted|chill|quiet|easy)\b/.test(clean)) {
    energyPreference = 'low';
  } else if (/\b(active|sweat|hype|turf|football|run|energy|energetic)\b/.test(clean)) {
    energyPreference = 'high';
  }

  // Detect mood
  let mood = fallbackMood.toLowerCase();
  for (const entry of MOOD_KEYWORDS) {
    if (entry.terms.some((term) => clean.includes(term))) {
      mood = entry.mood;
      break;
    }
  }

  const stopWords = new Set([
    'with', 'want', 'something', 'right', 'now', 'under', 'for', 'and', 'the',
    'are', 'have', 'just', 'like', 'some', 'feel', 'feeling', 'campus', 'near',
  ]);
  const keywords = clean
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length >= 3 && !stopWords.has(w));

  return {
    mood,
    budgetCap,
    groupSize,
    travelScope,
    durationMaxMinutes,
    energyPreference,
    indoorOutdoor,
    keywords,
  };
}

export interface RankSpontaneousParams {
  user: Pick<UserProfile, 'name' | 'interests' | 'preferredCategories' | 'budgetPreference'>;
  prompt?: string;
  moodOverride?: string;
  groupSizeOverride?: number;
  budgetCapOverride?: number | null;
  signals?: GroupDecisionSignalItem[];
  excludeIds?: string[];
  hour?: number;
}

export function rankSpontaneousOptions(params: RankSpontaneousParams): {
  topPick: SpontaneousPickItem;
  alternatives: SpontaneousPickItem[];
  candidatesForAi: SpontaneousPickItem[];
  contextSummary: string;
  parsedIntent: ParsedSpontaneousIntent;
} {
  const d = new Date();
  if (typeof params.hour === 'number') {
    d.setHours(params.hour, 0, 0, 0);
  }
  const autoSlot: ResolvedTimeSlot = getAutoTimeSlot(d);
  const parsedIntent = parseSpontaneousPrompt(
    params.prompt ?? '',
    params.moodOverride || 'spontaneous'
  );

  if (params.moodOverride) {
    parsedIntent.mood = params.moodOverride.toLowerCase();
  }
  if (typeof params.groupSizeOverride === 'number' && params.groupSizeOverride > 0) {
    parsedIntent.groupSize = params.groupSizeOverride;
  }
  if (params.budgetCapOverride !== undefined) {
    parsedIntent.budgetCap = params.budgetCapOverride;
  }

  const effectiveBudgetCap =
    parsedIntent.budgetCap !== null
      ? parsedIntent.budgetCap
      : typeof params.user.budgetPreference === 'number' && params.user.budgetPreference >= 0 && params.user.budgetPreference <= 500
      ? params.user.budgetPreference
      : null;

  const recs = decideForGroupNow({
    moodMode: 'collective',
    collectiveMood: parsedIntent.mood,
    personMoods: [],
    timeSlot: autoSlot,
    budgetCap: effectiveBudgetCap as any,
    allowOffCampus: parsedIntent.travelScope !== 'campus_only',
    travelScope: parsedIntent.travelScope,
    durationMaxMinutes: parsedIntent.durationMaxMinutes,
    indoorOutdoor: parsedIntent.indoorOutdoor,
    energyPreference: parsedIntent.energyPreference,
    groupSize: parsedIntent.groupSize,
    adaptiveSignals: params.signals ?? [],
    shuffleOffset: 0,
  });

  const excludeSet = new Set(params.excludeIds ?? []);

  // Keyword re-rank boost from raw user prompt so specific requests ("maggi", "badminton") jump to #1
  const keywordRanked = [...recs]
    .filter((r) => !excludeSet.has(r.id))
    .map((r) => {
      const haystack = `${r.title} ${r.description} ${r.category} ${r.location} ${r.funKit.ashokaSpotDetail}`.toLowerCase();
      let kwBoost = 0;
      for (const kw of parsedIntent.keywords) {
        if (haystack.includes(kw)) kwBoost += 22;
      }
      return { rec: r, combined: r.score + kwBoost };
    })
    .sort((a, b) => b.combined - a.combined)
    .map((entry) => entry.rec);

  const toItem = (r: (typeof keywordRanked)[number]): SpontaneousPickItem => ({
    id: r.id,
    title: r.title,
    description: r.description,
    category: r.category,
    location: r.location,
    estimatedBudget: r.estimatedBudget,
    durationLabel: r.durationLabel,
    durationMinutes: r.durationMinutes,
    idealGroupSize: `${r.minGroupSize}–${r.maxGroupSize} people`,
    isOffCampus: r.isOffCampus,
    imageUrl: r.imageUrl || '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    whyItFits: r.reasonSummary || `Matches ${parsedIntent.mood} vibe right now`,
    spotTip: r.funKit.ashokaSpotDetail,
    carryItems: r.funKit.carryItems,
    makeItFunTips: r.funKit.makeItFunTips,
    moodTags: [parsedIntent.mood],
  });

  const mapped = keywordRanked.map(toItem);
  const topPick = mapped[0] ?? {
    id: 'fallback-local-hangout',
    title: 'Local Cafe & Quick Table Hangout',
    description: 'Zero-prep catch-up over coffee, snacks, or a quick walk nearby.',
    category: 'Cafes',
    location: 'Neighborhood Cafe',
    estimatedBudget: 120,
    durationLabel: '30–45 mins',
    durationMinutes: 40,
    idealGroupSize: '2–8 people',
    isOffCampus: false,
    imageUrl: '/src/assets/images/activity_cafe_boardgames_1795626480298.jpg',
    whyItFits: 'Instant walk-in spot open right now',
    spotTip: 'Pick a nearby corner table and ping anyone free to drop by.',
    carryItems: ['Phone / UPI'],
    makeItFunTips: ['Play 2 quick rounds of Uno or Guess the Song.'],
    moodTags: [parsedIntent.mood],
  };

  const slotTitle =
    autoSlot === 'morning'
      ? 'Morning'
      : autoSlot === 'afternoon'
      ? 'Afternoon'
      : autoSlot === 'evening'
      ? 'Evening'
      : 'Late Night';

  const signalCount = params.signals?.length ?? 0;
  const contextSummary =
    signalCount > 0
      ? `Ranked for ${slotTitle} · ${parsedIntent.groupSize} ${parsedIntent.groupSize === 1 ? 'person' : 'people'} · learned from ${signalCount} past crew choices`
      : `Ranked for ${slotTitle} · ${parsedIntent.groupSize} ${parsedIntent.groupSize === 1 ? 'person' : 'people'}${effectiveBudgetCap !== null ? ` · ≤₹${effectiveBudgetCap}` : ''}`;

  return {
    topPick,
    alternatives: mapped.slice(1, 3),
    candidatesForAi: mapped.slice(0, 8),
    contextSummary,
    parsedIntent,
  };
}
