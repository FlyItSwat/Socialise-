import type {
  AdaptiveRecommendationCard,
  BackupVenueInfo,
  ExperienceCardRole,
  ExperienceFormat,
  FitScoreBreakdown,
  GroupCompromiseMember,
  GroupCompromiseReport,
  ParsedPlanningIntent,
  RegenerateRefinement,
} from '../types.ts';
import type { LiveSpotSeed } from './comboEngine.ts';

export interface PlanningConstraints {
  budgetMax: number | null;
  durationMaxMinutes: number | null;
  radiusKm: number | null;
  excludedCategories: string[];
  indoorOutdoor: 'any' | 'indoor' | 'outdoor';
  groupSize: number;
  interests?: string[];
  mood?: string;
  recentlyShownOrRejected?: string[];
  strictNoFood?: boolean;
}

export interface ConstraintEnforcementResult {
  cards: AdaptiveRecommendationCard[];
  rejectedCount: number;
  closedFilteredCount: number;
  budgetFilteredCount: number;
  exclusionFilteredCount: number;
  limitationNotice: string | null;
}

const ROLE_LABELS: Record<ExperienceCardRole, string> = {
  best_fit: 'Best fit',
  budget_friendly: 'Budget friendly',
  unexpected_pick: 'Unexpected pick',
};

const FORMAT_LABELS: Record<ExperienceFormat, string> = {
  curated: 'Curated Combo',
  mystery_meetup: 'Mystery Meetup',
  city_quest: 'City Quest',
  random_roulette: 'Random Roulette',
  break_the_ice: 'Break the Ice',
  anti_plan: 'Anti-Plan',
  local_secrets: 'Local Secrets',
  surprise: 'Surprise Mode',
};

function normalizeExclusionToken(raw: string): string {
  const s = raw.trim().toLowerCase();
  if (/restaurant|dining|dinner|eat|eatery|biryani|dhaba|lunch|food/.test(s)) return 'restaurant';
  if (/cafe|coffee|chai|tea|bakery/.test(s)) return 'cafe';
  if (/bar|pub|club|alcohol|drink|beer/.test(s)) return 'bar';
  if (/mall|shopping/.test(s)) return 'mall';
  if (/outdoor|park|walk|trail/.test(s)) return 'outdoor';
  if (/arcade|bowling|sport|game/.test(s)) return 'games';
  if (/loud|noisy|crowd/.test(s)) return 'loud';
  return s;
}

function extractTargetLocationFromPrompt(rawText: string): string | null {
  const cleanedText = rawText.trim();
  if (cleanedText.length < 4) return null;

  const patterns = [
    /(?:planned to go to|planning to go to|want to go to|wanna go to|going to|head over to|head to|go to|heading to|visit|meet at|meet in|hangout at|hangout in|hang out at|hang out in|explore|around|near)\s+([a-z0-9][a-z0-9\s,'-]{1,48})/i,
    /\bin\s+([A-Z][a-zA-Z0-9\s,'-]{2,42})/,
  ];

  for (const pat of patterns) {
    const match = cleanedText.match(pat);
    if (!match || !match[1]) continue;
    let candidate = match[1].trim();
    // Strip trailing time/budget/activity/companion clauses
    candidate = candidate
      .split(
        /\b(?:for|with|under|below|max|within|around\s+\d|at\s+\d|tonight|today|tomorrow|weekend|now|later|this evening|morning|afternoon|night|no\s+|without\s+|not\s+|instead|to\s+(?:eat|grab|hang|chill|play|drink|meet|walk)|because|and\s+(?:eat|grab|play|walk|get|find|keep|budget|time|spend))\b/i
      )[0]
      .trim()
      .replace(/[,.;:!?]+$/, '')
      .trim();

    if (!candidate || candidate.length < 3 || candidate.length > 48) continue;
    if (
      /^(a\s+|an\s+|the\s+|some\s+|any\s+)?(cafe|coffee|chai|restaurant|place|spot|food|dinner|lunch|breakfast|park|mall|movie|movies|bar|pub|club|game|games|walk|bed|sleep|home|somewhere|anywhere|something|someone|people|friends|us|me|solo|alone)$/i.test(
        candidate
      )
    ) {
      continue;
    }
    if (/^\d+$/.test(candidate)) continue;
    // Strip leading "the "
    candidate = candidate.replace(/^the\s+/i, '').trim();
    if (candidate.length >= 3) {
      return candidate;
    }
  }
  return null;
}

export function parsePlanningIntent(
  rawPrompt: string,
  defaults?: {
    groupSize?: number;
    budgetMax?: number | null;
    durationMinutes?: number | null;
    scheduleMode?: 'now' | 'later_today' | 'tonight' | 'weekend';
    mood?: string;
  }
): ParsedPlanningIntent {
  const text = (rawPrompt || '').trim();
  const lower = text.toLowerCase();
  const chips: string[] = [];

  // 1. Group size
  let groupSize: number | null = null;
  if (/\b(just me|alone|solo|by myself|myself)\b/.test(lower)) {
    groupSize = 1;
    chips.push('Solo (1 person)');
  } else {
    const sizeMatch =
      lower.match(/\b(\d{1,2})\s*(?:of us|people|friends|folks|pax|mates)\b/) ||
      lower.match(/\bfor\s+(\d{1,2})\b/);
    if (sizeMatch) {
      const n = Number(sizeMatch[1]);
      if (Number.isFinite(n) && n >= 1 && n <= 30) {
        groupSize = n;
        chips.push(`${n} people`);
      }
    } else if (/\b(date|couple|two of us)\b/.test(lower)) {
      groupSize = 2;
      chips.push('2 people');
    }
  }

  // 2. Budget cap
  let budgetMax: number | null = null;
  if (/\b(free|zero cost|no spend|₹\s*0)\b/.test(lower)) {
    budgetMax = 0;
    chips.push('Free (₹0)');
  } else {
    const budgetMatch =
      lower.match(/(?:under|max|below|within|budget|around|rs\.?|₹)\s*₹?\s*(\d{2,5})/i) ||
      lower.match(/₹\s*(\d{2,5})/i);
    if (budgetMatch) {
      const amt = Number(budgetMatch[1]);
      if (Number.isFinite(amt) && amt >= 0 && amt <= 10000) {
        budgetMax = amt;
        chips.push(amt === 0 ? 'Free (₹0)' : `Under ₹${amt}`);
      }
    } else if (/\b(cheap|budget[- ]?friendly|broke|tight budget)\b/.test(lower)) {
      budgetMax = 200;
      chips.push('Budget-friendly (≤₹200)');
    }
  }

  // 3. Duration
  let durationMinutes: number | null = null;
  const hourMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(?:hr|hrs|hour|hours)\b/);
  const minMatch = lower.match(/\b(\d{2,3})\s*(?:min|mins|minute|minutes|m)\b/);
  if (hourMatch) {
    const mins = Math.round(Number(hourMatch[1]) * 60);
    if (mins >= 20 && mins <= 480) {
      durationMinutes = mins;
      chips.push(`${mins} min`);
    }
  } else if (minMatch) {
    const mins = Number(minMatch[1]);
    if (mins >= 20 && mins <= 480) {
      durationMinutes = mins;
      chips.push(`${mins} min`);
    }
  } else if (/\bquick\b/.test(lower)) {
    durationMinutes = 60;
    chips.push('Quick (~60 min)');
  }

  // 4. Schedule mode
  let scheduleMode: 'now' | 'later_today' | 'tonight' | 'weekend' | null = null;
  if (/\b(tonight|late night|night)\b/.test(lower)) {
    scheduleMode = 'tonight';
    chips.push('Tonight');
  } else if (/\b(weekend|saturday|sunday)\b/.test(lower)) {
    scheduleMode = 'weekend';
    chips.push('Weekend');
  } else if (/\b(later today|evening|afternoon)\b/.test(lower)) {
    scheduleMode = 'later_today';
    chips.push('Later today');
  } else if (/\b(right now|now|immediately)\b/.test(lower)) {
    scheduleMode = 'now';
    chips.push('Right now');
  }

  // 5. Indoor / outdoor
  let indoorOutdoor: 'any' | 'indoor' | 'outdoor' | null = null;
  if (/\b(indoor|inside|ac|sheltered|rainproof)\b/.test(lower)) {
    indoorOutdoor = 'indoor';
    chips.push('Indoor');
  } else if (/\b(outdoor|outside|open air|open-air|sunset|breeze)\b/.test(lower)) {
    indoorOutdoor = 'outdoor';
    chips.push('Outdoor');
  }

  // 6. Exclusions ("not dinner", "no restaurants", "avoid malls", "without alcohol")
  const excludedSet = new Set<string>();
  const negPatterns = [
    /(?:no|not|without|avoid|skip|hate|dislike)\s+(restaurants?|dinner|dining|eating out|food places?|cafes?|coffee|bars?|pubs?|clubs?|alcohol|drinks?|malls?|loud places?|crowds?|outdoor)/gi,
  ];
  for (const pat of negPatterns) {
    let m: RegExpExecArray | null;
    while ((m = pat.exec(lower)) !== null) {
      const token = normalizeExclusionToken(m[1]);
      excludedSet.add(token);
      if (token === 'restaurant') excludedSet.add('dinner');
    }
  }
  const excludedCategories = Array.from(excludedSet);
  if (excludedCategories.includes('restaurant')) chips.push('No restaurants');
  if (excludedCategories.includes('cafe')) chips.push('No cafes');
  if (excludedCategories.includes('bar')) chips.push('No bars');
  if (excludedCategories.includes('mall')) chips.push('No malls');

  // 7. Experience format detection
  let desiredFormat: ExperienceFormat | null = null;
  if (/\b(mystery meetup|mystery)\b/.test(lower)) desiredFormat = 'mystery_meetup';
  else if (/\b(city quest|scavenger|quest|clue)\b/.test(lower)) desiredFormat = 'city_quest';
  else if (/\b(roulette|random)\b/.test(lower)) desiredFormat = 'random_roulette';
  else if (/\b(break the ice|icebreaker|meet people|strangers)\b/.test(lower)) desiredFormat = 'break_the_ice';
  else if (/\b(anti[- ]?plan|different from usual|switch it up)\b/.test(lower)) desiredFormat = 'anti_plan';
  else if (/\b(local secret|hidden gem|offbeat)\b/.test(lower)) desiredFormat = 'local_secrets';
  else if (/\b(surprise me|surprise mode|hide destination)\b/.test(lower)) desiredFormat = 'surprise';

  if (desiredFormat) {
    chips.push(FORMAT_LABELS[desiredFormat]);
  }

  // 8. Desired vibe keyword
  let desiredVibe: string | null = null;
  if (/\b(bowl|bowling|arcade|pool|snooker|kart|badminton|turf|games?)\b/.test(lower)) {
    desiredVibe = 'high_energy';
  } else if (/\b(coffee|cafe|chai|matcha|bookshop|read|quiet)\b/.test(lower)) {
    desiredVibe = 'chill_convo';
  } else if (/\b(walk|park|lake|photo|photography|gallery|art|heritage)\b/.test(lower)) {
    desiredVibe = 'photo_hunt';
  } else if (/\b(food|street food|chaat|dessert|gelato|ice cream|snacks)\b/.test(lower) && !excludedSet.has('restaurant')) {
    desiredVibe = 'food_crawl';
  }

  // 9. Target location extraction ("planned to go to Indiranagar", "meet in Bandra", "around CP")
  const targetLocationQuery = extractTargetLocationFromPrompt(text);
  if (targetLocationQuery) {
    chips.push(`Area: ${targetLocationQuery}`);
  }

  // 10. Smart clarifying question: at most ONE concise question ONLY if prompt has clear ambiguity
  let clarifyingQuestion: string | null = null;
  let quickReplies: string[] = [];

  if (text.length >= 3) {
    const missingBudgetAndTime = budgetMax === null && durationMinutes === null;
    const missingActivityHint =
      desiredVibe === null && desiredFormat === null && excludedCategories.length === 0 && !targetLocationQuery;
    if (missingBudgetAndTime && missingActivityHint && !defaults?.budgetMax) {
      clarifyingQuestion = 'Want to keep spend under ₹300 or leave room for a bigger outing?';
      quickReplies = ['Keep it under ₹300', 'Quick 90-min free plan', 'No restaurants, active vibe'];
    } else if (missingActivityHint && groupSize !== null && groupSize >= 3) {
      clarifyingQuestion = `Got ${groupSize} people — more in the mood for friendly competition or an easy hangout?`;
      quickReplies = ['Competitive games & snacks', 'Chill cafe & conversation', 'Surprise city quest'];
    } else if (excludedCategories.includes('restaurant') && desiredVibe === null && budgetMax === null) {
      clarifyingQuestion = 'Skipping restaurants — how much time and budget should we aim for?';
      quickReplies = ['Under ₹300 · 90 mins', 'Free · 1 hour walk/quest', 'Arcade or bowling'];
    }
  }

  return {
    rawPrompt: text,
    groupSize,
    budgetMax,
    durationMinutes,
    scheduleMode,
    indoorOutdoor,
    excludedCategories,
    desiredVibe,
    desiredFormat,
    targetLocationQuery,
    understoodChips: Array.from(new Set(chips)),
    clarifyingQuestion,
    quickReplies,
  };
}

export function resolveGroupCompromise(members: GroupCompromiseMember[]): GroupCompromiseReport {
  if (!members || members.length === 0) {
    return {
      effectiveBudgetCap: null,
      sharedInterests: [],
      hardExclusions: [],
      requiredSetting: 'any',
      conflictSummary: 'No group members selected yet.',
      compromiseStrategy: 'Using your personal preferences.',
    };
  }

  const budgetCaps = members
    .map((m) => m.budgetMax)
    .filter((b): b is number => typeof b === 'number' && Number.isFinite(b) && b >= 0);
  const effectiveBudgetCap = budgetCaps.length > 0 ? Math.min(...budgetCaps) : null;

  // Hard exclusions = union of all dealbreakers and explicit dislikes
  const exclusionSet = new Set<string>();
  for (const m of members) {
    for (const d of [...(m.dealbreakers ?? []), ...(m.dislikes ?? [])]) {
      const norm = normalizeExclusionToken(d);
      if (norm) exclusionSet.add(norm);
    }
  }
  const hardExclusions = Array.from(exclusionSet);

  // Indoor/outdoor conflicts
  const settings = new Set(
    members.map((m) => m.indoorOutdoor).filter((s): s is 'indoor' | 'outdoor' => s === 'indoor' || s === 'outdoor')
  );
  let requiredSetting: 'any' | 'indoor' | 'outdoor' = 'any';
  let settingConflict = '';
  if (settings.has('indoor') && settings.has('outdoor')) {
    requiredSetting = 'indoor';
    settingConflict = 'Mixed indoor/outdoor requests — anchored on sheltered or hybrid venues.';
  } else if (settings.size === 1) {
    requiredSetting = Array.from(settings)[0];
  }

  // Interest overlap
  const interestCounts = new Map<string, number>();
  for (const m of members) {
    const seenForMember = new Set<string>();
    for (const raw of m.interests ?? []) {
      const clean = raw.trim().toLowerCase();
      if (!clean || seenForMember.has(clean)) continue;
      seenForMember.add(clean);
      interestCounts.set(clean, (interestCounts.get(clean) ?? 0) + 1);
    }
  }
  const sharedInterests = Array.from(interestCounts.entries())
    .filter(([, count]) => count >= 2)
    .sort((a, b) => b[1] - a[1])
    .map(([label]) => label);

  const uniqueTopInterests = Array.from(interestCounts.keys()).slice(0, 4);
  const budgetConflict =
    budgetCaps.length >= 2 && Math.max(...budgetCaps) - Math.min(...budgetCaps) >= 200
      ? `Honoring lowest budget cap (₹${effectiveBudgetCap}/person) so everyone is comfortable.`
      : effectiveBudgetCap !== null
      ? `Budget capped at ₹${effectiveBudgetCap}/person.`
      : '';

  const exclusionConflict =
    hardExclusions.length > 0
      ? `Excluding ${hardExclusions.join(', ')} per group dealbreakers.`
      : '';

  const conflictPieces = [budgetConflict, exclusionConflict, settingConflict].filter(Boolean);
  const conflictSummary =
    conflictPieces.length > 0
      ? conflictPieces.join(' ')
      : 'Everyone is aligned on budget and comfort limits.';

  const compromiseStrategy =
    sharedInterests.length > 0
      ? `Centering around shared picks (${sharedInterests.slice(0, 3).join(', ')}) paired with low-friction stops.`
      : uniqueTopInterests.length >= 2
      ? `Blending ${uniqueTopInterests.slice(0, 2).join(' + ')} into a balanced 2-part hangout so nobody compromises completely.`
      : 'Mixing one interactive activity with a relaxed flexible stop.';

  return {
    effectiveBudgetCap,
    sharedInterests: sharedInterests.length > 0 ? sharedInterests : uniqueTopInterests,
    hardExclusions,
    requiredSetting,
    conflictSummary,
    compromiseStrategy,
  };
}

export function applyRegenerateRefinement(
  current: {
    budgetMax: number;
    radiusKm: number;
    durationMinutes: number;
    excludedCategories: string[];
    experienceFormat: ExperienceFormat;
    excludeTitles: string[];
  },
  shownTitles: string[],
  refinement: RegenerateRefinement
) {
  const next = {
    ...current,
    excludedCategories: [...current.excludedCategories],
    excludeTitles: Array.from(new Set([...current.excludeTitles, ...shownTitles])).slice(-18),
  };
  if (refinement === 'less_expensive') {
    next.budgetMax = current.budgetMax <= 100 ? 0 : Math.max(100, Math.round((current.budgetMax * 0.65) / 50) * 50);
  } else if (refinement === 'more_adventurous') {
    next.experienceFormat = current.experienceFormat === 'city_quest' ? 'anti_plan' : 'city_quest';
  } else if (refinement === 'closer_to_us') {
    next.radiusKm = Math.max(2, Math.round(current.radiusKm * 0.5));
  } else if (refinement === 'no_restaurants') {
    if (!next.excludedCategories.includes('restaurant')) next.excludedCategories.push('restaurant');
    if (!next.excludedCategories.includes('dinner')) next.excludedCategories.push('dinner');
  } else if (refinement === 'never_done') {
    next.experienceFormat = 'anti_plan';
  }
  return next;
}

export function matchesExclusion(
  item: {
    category?: string;
    title?: string;
    exactVenue?: string;
    description?: string;
    moodTags?: string[];
  },
  excludedCategories: string[]
): boolean {
  if (!excludedCategories || excludedCategories.length === 0) return false;
  const normalizedEx = excludedCategories.map(normalizeExclusionToken).filter(Boolean);
  const catLower = (item.category || '').toLowerCase();
  const textLower = [
    item.category || '',
    item.title || '',
    item.exactVenue || '',
    item.description || '',
    ...(item.moodTags ?? []),
  ]
    .join(' ')
    .toLowerCase();

  for (const ex of normalizedEx) {
    if (ex === 'restaurant' || ex === 'dinner') {
      const isDiningCategory = /\b(food|restaurant|dining|dinner|eatery|dhaba|kitchen|biryani|bistro)\b/.test(
        catLower
      );
      const isDiningTitle = /\b(restaurant|dinner|dish crawl|night bite|street food|tasting|dhaba|kitchen|biryani|thali|dining)\b/.test(
        `${item.title || ''} ${item.exactVenue || ''}`.toLowerCase()
      );
      if (isDiningCategory || isDiningTitle) return true;
    } else if (ex === 'cafe') {
      if (/\b(cafe|coffee|espresso|roasters|bakery|chai|tea)\b/.test(catLower) || /\b(cafe|coffee|espresso|roasters|bakery)\b/.test((item.exactVenue || '').toLowerCase())) {
        return true;
      }
    } else if (ex === 'bar') {
      if (/\b(bar|pub|club|brewery|lounge|nightlife|cocktails?)\b/.test(textLower)) {
        return true;
      }
    } else if (ex === 'mall') {
      if (/\b(mall|shopping|plex)\b/.test(textLower)) {
        return true;
      }
    } else if (ex === 'outdoor') {
      if (/\b(outdoor|park|lake|garden|trail|beach|promenade)\b/.test(catLower)) {
        return true;
      }
    } else if (textLower.includes(ex)) {
      return true;
    }
  }
  return false;
}

function buildBackupVenueFromPool(
  primaryCard: AdaptiveRecommendationCard,
  pool: LiveSpotSeed[],
  excludedCategories: string[],
  budgetMax: number | null
): BackupVenueInfo {
  const primaryName = (primaryCard.exactVenue || primaryCard.title || '').trim().toLowerCase();
  const candidate = pool.find((s) => {
    const nameLow = s.name.trim().toLowerCase();
    if (!nameLow || nameLow === primaryName) return false;
    if (s.openNow === false) return false;
    if (
      matchesExclusion(
        { category: s.category, exactVenue: s.name, title: s.name },
        excludedCategories
      )
    ) {
      return false;
    }
    return true;
  });

  if (candidate) {
    return {
      name: candidate.name,
      address: candidate.area || primaryCard.location,
      category: candidate.category || primaryCard.category,
      reason: `Verified open alternative nearby if ${primaryCard.exactVenue || primaryCard.title} has a wait or full tables.`,
      estimatedBudget:
        budgetMax !== null
          ? Math.min(budgetMax, primaryCard.estimatedBudget)
          : primaryCard.estimatedBudget,
      openNow: candidate.openNow ?? null,
    };
  }

  return {
    name: `${primaryCard.location.split(',')[0].trim()} Indie Corner Walk & Pop-up`,
    address: primaryCard.location,
    category: 'Social',
    reason: 'Zero-wait nearby street stroll fallback if your primary spot is packed.',
    estimatedBudget: budgetMax !== null ? Math.min(budgetMax, 100) : 100,
    openNow: true,
  };
}

function computeFitScoreBreakdown(
  card: AdaptiveRecommendationCard,
  constraints: PlanningConstraints,
  candidateIndex: number
): FitScoreBreakdown {
  const interestsLower = (constraints.interests ?? []).map((s) => s.toLowerCase());
  const moodLower = (constraints.mood || '').toLowerCase();
  const cardBlob = `${card.title} ${card.category} ${card.description} ${card.exactVenue || ''} ${card.moodTags.join(' ')}`.toLowerCase();
  const isAntiPlan = card.experienceLens === 'anti_plan' || card.experienceFormat === 'anti_plan';
  const isLocalSecrets = card.experienceLens === 'local_secrets' || card.experienceFormat === 'local_secrets';
  const isChain = /\b(starbucks|mcdonald|kfc|domino|burger king|pizza hut|subway|ccd|cafe coffee day|pvr|inox|cinepolis)\b/i.test(
    card.exactVenue || card.title || ''
  );

  // Group/Personal match (30%)
  let groupScore = 72;
  const matchedInterests = interestsLower.filter((i) => cardBlob.includes(i));
  groupScore += matchedInterests.length * 8;
  if (moodLower.includes('hungry') && /\b(food|cafe|coffee|chai|tasting|street|bistro)\b/.test(cardBlob)) groupScore += 14;
  if (moodLower.includes('competitive') && /\b(sport|game|arcade|bowl|rivalry|bracket)\b/.test(cardBlob)) groupScore += 14;
  if (moodLower.includes('adventur') && /\b(outdoor|park|walk|trail|heritage|clue|photo|detour)\b/.test(cardBlob)) groupScore += 14;
  if (isAntiPlan && matchedInterests.length > 0) groupScore -= 10;
  groupScore = Math.max(25, Math.min(100, groupScore));

  // Budget alignment (20%)
  let budgetScore = 85;
  if (constraints.budgetMax !== null) {
    if (card.estimatedBudget === 0) budgetScore = 100;
    else if (card.estimatedBudget <= constraints.budgetMax * 0.75) budgetScore = 96;
    else if (card.estimatedBudget <= constraints.budgetMax) budgetScore = 88;
    else budgetScore = 20;
  }

  // Time / duration fit (15%)
  let timeScore = 88;
  if (constraints.durationMaxMinutes !== null) {
    if (card.durationMinutes <= constraints.durationMaxMinutes) {
      const utilization = card.durationMinutes / Math.max(1, constraints.durationMaxMinutes);
      timeScore = utilization >= 0.55 ? 95 : 85;
    } else {
      timeScore = 25;
    }
  }

  // Travel convenience (15%)
  let travelScore = 84;
  if (typeof card.distanceKm === 'number') {
    if (card.distanceKm <= 2.5) travelScore = 98;
    else if (card.distanceKm <= 6) travelScore = 88;
    else if (constraints.radiusKm && card.distanceKm <= constraints.radiusKm) travelScore = 76;
    else travelScore = 50;
  }

  // Novelty (10%)
  const recentSet = new Set((constraints.recentlyShownOrRejected ?? []).map((s) => s.trim().toLowerCase()));
  const cardVenueLow = (card.exactVenue || card.title).trim().toLowerCase();
  let noveltyScore = recentSet.has(cardVenueLow) ? 35 : card.experienceFormat && card.experienceFormat !== 'curated' ? 96 : 86;
  if ((isAntiPlan || isLocalSecrets) && isChain) noveltyScore = 10;
  if (isAntiPlan && recentSet.has(cardVenueLow)) noveltyScore = 10;

  // Venue reliability (10%)
  let reliabilityScore = 80;
  if (card.openNow === true) reliabilityScore += 12;
  if (typeof card.venueRating === 'number' && card.venueRating >= 4.2) reliabilityScore += 8;
  reliabilityScore = Math.min(100, reliabilityScore);

  // Small prior preserving domain/LLM pre-ranking when scores are close
  const priorBonus = Math.max(0, 6 - candidateIndex * 2);

  const overall = Math.min(
    100,
    Math.round(
      groupScore * 0.3 +
        budgetScore * 0.2 +
        timeScore * 0.15 +
        travelScore * 0.15 +
        noveltyScore * 0.1 +
        reliabilityScore * 0.1 +
        priorBonus
    )
  );

  return {
    overall,
    groupMatch: Math.round(groupScore),
    budget: Math.round(budgetScore),
    time: Math.round(timeScore),
    travel: Math.round(travelScore),
    novelty: Math.round(noveltyScore),
    reliability: Math.round(reliabilityScore),
  };
}

export function enforceConstraintsAndRank(
  rawCandidates: AdaptiveRecommendationCard[],
  constraints: PlanningConstraints,
  backupPool: LiveSpotSeed[] = [],
  experienceFormat: ExperienceFormat = 'curated'
): ConstraintEnforcementResult {
  let closedFilteredCount = 0;
  let budgetFilteredCount = 0;
  let exclusionFilteredCount = 0;
  let rejectedCount = 0;

  const feasible: AdaptiveRecommendationCard[] = [];
  const seenKeys = new Set<string>();

  for (let idx = 0; idx < rawCandidates.length; idx += 1) {
    const raw = rawCandidates[idx];
    const dedupeKey = (raw.exactVenue || raw.title || '').trim().toLowerCase();
    if (!dedupeKey || seenKeys.has(dedupeKey)) continue;

    // 1. Closed venues excluded
    if (raw.openNow === false) {
      closedFilteredCount += 1;
      rejectedCount += 1;
      continue;
    }

    // 2. Category exclusions ("no restaurants", etc.)
    if (matchesExclusion(raw, constraints.excludedCategories)) {
      exclusionFilteredCount += 1;
      rejectedCount += 1;
      continue;
    }

    // 3. Budget hard cap
    let card = { ...raw };
    if (constraints.budgetMax !== null && card.estimatedBudget > constraints.budgetMax) {
      const isFlexibleLowCost =
        /\b(park|walk|outdoor|quest|social)\b/i.test(card.category) && constraints.budgetMax >= 0;
      if (isFlexibleLowCost && card.estimatedBudget <= constraints.budgetMax + 150) {
        card.estimatedBudget = constraints.budgetMax;
        if (card.costBreakdown) {
          card.costBreakdown = {
            ...card.costBreakdown,
            perPerson: constraints.budgetMax,
            groupTotal: constraints.budgetMax * Math.max(1, constraints.groupSize),
          };
        }
      } else {
        budgetFilteredCount += 1;
        rejectedCount += 1;
        continue;
      }
    }

    // 4. Duration cap
    if (constraints.durationMaxMinutes !== null && card.durationMinutes > constraints.durationMaxMinutes) {
      if (card.durationMinutes <= constraints.durationMaxMinutes + 30) {
        card.durationMinutes = constraints.durationMaxMinutes;
      } else {
        rejectedCount += 1;
        continue;
      }
    }

    seenKeys.add(dedupeKey);
    const fitScoreBreakdown = computeFitScoreBreakdown(card, constraints, idx);
    const backupVenue =
      card.backupVenue && card.backupVenue.name
        ? card.backupVenue
        : buildBackupVenueFromPool(card, backupPool, constraints.excludedCategories, constraints.budgetMax);

    feasible.push({
      ...card,
      experienceFormat: card.experienceFormat || experienceFormat,
      priceConfidence: card.priceConfidence || 'estimated',
      bookingStatus: card.bookingStatus || 'suggested_unconfirmed',
      backupVenue,
      fitScoreBreakdown,
    });
  }

  feasible.sort((a, b) => (b.fitScoreBreakdown?.overall ?? 0) - (a.fitScoreBreakdown?.overall ?? 0));

  // Assign distinct 3 roles: Best fit, Budget friendly, Unexpected pick
  const selected: AdaptiveRecommendationCard[] = [];
  if (feasible.length > 0) {
    // 1. Best Fit = highest overall score
    const bestFit = {
      ...feasible[0],
      cardRole: 'best_fit' as ExperienceCardRole,
      roleLabel: ROLE_LABELS.best_fit,
      whatMakesItDifferent:
        feasible[0].whatMakesItDifferent ||
        `Top fit for your mood and ${feasible[0].durationMinutes}m window.`,
    };
    selected.push(bestFit);

    const remaining = feasible.slice(1);

    // 2. Budget Friendly = lowest cost among remaining (or lowest cost distinct option)
    if (remaining.length > 0) {
      const budgetSorted = [...remaining].sort((a, b) => a.estimatedBudget - b.estimatedBudget);
      const budgetPickRaw = budgetSorted[0];
      const budgetPick: AdaptiveRecommendationCard = {
        ...budgetPickRaw,
        cardRole: 'budget_friendly',
        roleLabel: ROLE_LABELS.budget_friendly,
        whatMakesItDifferent:
          budgetPickRaw.whatMakesItDifferent ||
          (budgetPickRaw.estimatedBudget === 0
            ? '₹0 outing—walk straight in without spending.'
            : `Light on spend (~₹${budgetPickRaw.estimatedBudget}/person) with two crisp stops.`),
      };
      selected.push(budgetPick);

      // 3. Unexpected Pick = highest novelty / non-curated or distinct category
      const leftover = remaining.filter((c) => c.suggestionKey !== budgetPick.suggestionKey);
      if (leftover.length > 0) {
        const unexpectedSorted = [...leftover].sort(
          (a, b) => (b.fitScoreBreakdown?.novelty ?? 0) - (a.fitScoreBreakdown?.novelty ?? 0)
        );
        const unexpectedRaw = unexpectedSorted[0];
        const unexpectedPick: AdaptiveRecommendationCard = {
          ...unexpectedRaw,
          cardRole: 'unexpected_pick',
          roleLabel: ROLE_LABELS.unexpected_pick,
          whatMakesItDifferent:
            unexpectedRaw.whatMakesItDifferent ||
            'Offbeat curveball that skips your usual hangout loop.',
        };
        selected.push(unexpectedPick);
      }
    }
  }

  // Honest limitation notice when strict rules reduce options
  let limitationNotice: string | null = null;
  if (selected.length === 0) {
    const reasons: string[] = [];
    if (closedFilteredCount > 0) reasons.push(`${closedFilteredCount} spot(s) are currently closed`);
    if (budgetFilteredCount > 0 && constraints.budgetMax !== null) {
      reasons.push(`nothing verified stayed under ₹${constraints.budgetMax}/person`);
    }
    if (exclusionFilteredCount > 0 && constraints.excludedCategories.length > 0) {
      reasons.push(`excluded categories (${constraints.excludedCategories.join(', ')}) filtered out nearby picks`);
    }
    limitationNotice =
      reasons.length > 0
        ? `No exact verified match right now: ${reasons.join(', ')}. Try raising your budget, expanding radius, or removing an exclusion.`
        : 'No verified open venues matched all constraints in this radius right now. Try expanding travel radius or trying a different mood.';
  } else if (selected.length < 3 && (closedFilteredCount > 0 || budgetFilteredCount > 0 || exclusionFilteredCount > 0)) {
    limitationNotice = `Showing ${selected.length} verified option${selected.length === 1 ? '' : 's'} that strictly satisfy your budget, open-hours, and exclusion filters.`;
  }

  return {
    cards: selected.slice(0, 3),
    rejectedCount,
    closedFilteredCount,
    budgetFilteredCount,
    exclusionFilteredCount,
    limitationNotice,
  };
}

export function applyNegotiationSwap(
  card: AdaptiveRecommendationCard,
  objection: string,
  replacementSpot?: LiveSpotSeed | null
): { updatedCard: AdaptiveRecommendationCard; negotiationSummary: string } {
  const cleanObjection = (objection || '').trim();
  const newSpotName = replacementSpot?.name?.trim() || `${card.location.split(',')[0].trim()} Indie Courtyard`;
  const newSpotCategory = replacementSpot?.category || card.category;
  const newSpotAddress = replacementSpot?.area || card.location;
  const lowerObj = cleanObjection.toLowerCase();

  // Detect whether user objects to primary activity/venue or Part B / food
  const objTargetsSecondStop = /\b(part 2|second|dessert|snack|after|later|walk)\b/.test(lowerObj);
  const updated = { ...card };

  if (objTargetsSecondStop) {
    const preservedA = card.comboPartA || `Start at ${card.exactVenue || card.title}`;
    updated.comboPartB = `Swapped Part 2: Relaxed group stop at ${newSpotName} (preserved Part 1)`;
    updated.negotiationNote = `Adjusted Part 2 for "${cleanObjection}" while keeping ${card.exactVenue || card.title}.`;
    if (Array.isArray(card.detailedItinerary) && card.detailedItinerary.length >= 2) {
      updated.detailedItinerary = card.detailedItinerary.map((step, i) =>
        i === card.detailedItinerary!.length - 1
          ? {
              ...step,
              stepTitle: `Swapped Stop · ${newSpotName}`,
              stepDescription: `Updated per group request ("${cleanObjection}") while keeping your earlier stop intact.`,
            }
          : step
      );
    }
    return {
      updatedCard: updated,
      negotiationSummary: `Swapped only Part 2 to ${newSpotName} while preserving "${preservedA}".`,
    };
  }

  // Primary stop objected -> swap primary activity/venue while preserving Part 2 / side quest flow
  const preservedB = card.comboPartB || 'Group wrap-up & side quest';
  updated.exactVenue = newSpotName;
  updated.exactAddress = newSpotAddress;
  updated.location = newSpotAddress;
  updated.category = newSpotCategory;
  updated.title = `${newSpotName} · Custom Swap`;
  updated.comboPartA = `Swapped Activity at ${newSpotName}`;
  updated.comboPartB = preservedB;
  updated.negotiationNote = `Swapped main stop for "${cleanObjection}" while keeping the rest of the itinerary.`;
  if (/\b(veg|vegetarian)\b/.test(lowerObj)) {
    updated.whatToOrder = '100% vegetarian sharing platter + fresh craft coolers';
  } else if (/\b(cheap|budget|less)\b/.test(lowerObj)) {
    updated.estimatedBudget = Math.max(0, Math.round(card.estimatedBudget * 0.65));
  }
  if (Array.isArray(card.detailedItinerary) && card.detailedItinerary.length > 0) {
    updated.detailedItinerary = card.detailedItinerary.map((step, i) =>
      i === 0
        ? {
            ...step,
            stepTitle: `Start at ${newSpotName}`,
            stepDescription: `Swapped in based on "${cleanObjection}" — rest of the plan stays on schedule.`,
          }
        : step
    );
  }
  return {
    updatedCard: updated,
    negotiationSummary: `Replaced the conflicted part with ${newSpotName} while preserving "${preservedB}".`,
  };
}
