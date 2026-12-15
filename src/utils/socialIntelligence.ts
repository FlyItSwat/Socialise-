import {
  CATEGORY_DEFAULT_IMAGES,
  CURATED_SUGGESTIONS,
  type CuratedSuggestion,
} from '../shared/constants.ts';
import type {
  ActivitySummary,
  AdaptiveRecommendationCard,
  ConnectionCandidate,
  FriendCompatibilityInsight,
  GroupItem,
  HomeEntryMode,
  RecommendationFeedbackReason,
  RecommendationLogicReason,
  SocialAchievementBadge,
  SocialIntelligenceProfile,
  SocialWrappedSummary,
  SquadChemistrySummary,
  TemporaryActivityGroupItem,
} from '../types.ts';
import { getAutoTimeSlot, type ResolvedTimeSlot, type TravelScope } from './decideEngine.ts';
import { formatConciergeBestWindow } from './conciergeFlow.ts';

export function createDefaultSocialProfile(
  userId: number,
  seed?: Partial<SocialIntelligenceProfile>
): SocialIntelligenceProfile {
  return {
    userId,
    interests: seed?.interests ?? [],
    favouriteActivities: seed?.favouriteActivities ?? [],
    preferredSpendingMin: seed?.preferredSpendingMin ?? 0,
    preferredSpendingMax: seed?.preferredSpendingMax ?? 400,
    preferredGroupSizeMin: seed?.preferredGroupSizeMin ?? 2,
    preferredGroupSizeMax: seed?.preferredGroupSizeMax ?? 6,
    socialEnergy: seed?.socialEnergy ?? 'balanced',
    preferredEnvironments: seed?.preferredEnvironments ?? ['outdoors', 'indoors'],
    foodPreferences: seed?.foodPreferences ?? ['cafes', 'street_food'],
    competitiveVsRelaxed: seed?.competitiveVsRelaxed ?? 'balanced',
    spontaneousVsPlanned: seed?.spontaneousVsPlanned ?? 'spontaneous',
    preferredTimes: seed?.preferredTimes ?? ['evening', 'night'],
    opennessToNewPeople: seed?.opennessToNewPeople ?? 'medium',
    triedActivities: seed?.triedActivities ?? [],
    rejectedActivities: seed?.rejectedActivities ?? [],
    favouriteExperiences: seed?.favouriteExperiences ?? [],
    personalityTraits: seed?.personalityTraits ?? [],
    learnedWeights: seed?.learnedWeights ?? {},
    quietHoursStart: seed?.quietHoursStart ?? 1,
    quietHoursEnd: seed?.quietHoursEnd ?? 8,
    nudgeFrequency: seed?.nudgeFrequency ?? 'balanced',
    allowMoodSharing: seed?.allowMoodSharing ?? true,
    allowPreferenceMatching: seed?.allowPreferenceMatching ?? true,
    dismissedNudgeKeys: seed?.dismissedNudgeKeys ?? [],
    updatedAt: seed?.updatedAt ?? new Date().toISOString(),
  };
}

export function resetLearnedSocialPreferences(
  profile: SocialIntelligenceProfile
): SocialIntelligenceProfile {
  return {
    ...profile,
    triedActivities: [],
    rejectedActivities: [],
    favouriteExperiences: [],
    learnedWeights: {},
    dismissedNudgeKeys: [],
    updatedAt: new Date().toISOString(),
  };
}

export function applyRecommendationFeedback(
  profile: SocialIntelligenceProfile,
  event: {
    suggestionKey: string;
    title: string;
    category: string;
    estimatedBudget: number;
    isOffCampus: boolean;
    reason: RecommendationFeedbackReason;
  }
): SocialIntelligenceProfile {
  const weights: Record<string, number> = { ...(profile.learnedWeights ?? {}) };
  const catKey = `cat:${event.category}`;
  const currentCatWeight = weights[catKey] ?? 0;

  let preferredSpendingMax = profile.preferredSpendingMax;
  let favouriteActivities = [...profile.favouriteActivities];
  let triedActivities = [...profile.triedActivities];
  let rejectedActivities = [...profile.rejectedActivities];
  let favouriteExperiences = [...profile.favouriteExperiences];

  const uniqPush = (list: string[], value: string, maxLen = 40) => {
    const clean = value.trim();
    if (!clean) return list;
    const filtered = list.filter((x) => x.toLowerCase() !== clean.toLowerCase());
    return [clean, ...filtered].slice(0, maxLen);
  };

  switch (event.reason) {
    case 'loved': {
      weights[catKey] = Math.min(60, currentCatWeight + 15);
      favouriteActivities = uniqPush(favouriteActivities, event.category, 15);
      favouriteExperiences = uniqPush(favouriteExperiences, event.title, 20);
      triedActivities = uniqPush(triedActivities, event.title, 40);
      break;
    }
    case 'too_expensive': {
      const targetCap =
        event.estimatedBudget > 50
          ? Math.max(100, event.estimatedBudget - 50)
          : Math.max(100, preferredSpendingMax - 50);
      preferredSpendingMax = Math.min(preferredSpendingMax, targetCap);
      weights['pref:budget_conscious'] = Math.min(50, (weights['pref:budget_conscious'] ?? 0) + 15);
      rejectedActivities = uniqPush(rejectedActivities, `${event.title} (too expensive)`, 40);
      break;
    }
    case 'too_far': {
      weights['pref:on_campus_bias'] = Math.min(50, (weights['pref:on_campus_bias'] ?? 0) + 18);
      if (event.isOffCampus) {
        rejectedActivities = uniqPush(rejectedActivities, `${event.title} (too far)`, 40);
      }
      break;
    }
    case 'already_done': {
      triedActivities = uniqPush(triedActivities, event.title, 40);
      weights[`tried:${event.suggestionKey}`] = -25;
      break;
    }
    case 'not_interested':
    case 'not_my_vibe': {
      weights[catKey] = Math.max(-45, currentCatWeight - 14);
      rejectedActivities = uniqPush(rejectedActivities, event.title, 40);
      break;
    }
    case 'suggest_different': {
      weights[`skip:${event.suggestionKey}`] = -18;
      break;
    }
  }

  return {
    ...profile,
    preferredSpendingMax,
    favouriteActivities,
    triedActivities,
    rejectedActivities,
    favouriteExperiences,
    learnedWeights: weights,
    updatedAt: new Date().toISOString(),
  };
}

function inferEnvironment(s: CuratedSuggestion): 'quiet' | 'energetic' | 'outdoors' | 'indoors' {
  if (s.energyLevel === 'high') return 'energetic';
  if (s.indoorOrOutdoor === 'outdoor') return 'outdoors';
  if (s.indoorOrOutdoor === 'indoor') return 'indoors';
  return 'quiet';
}

function formatGroupSizeRange(min: number, max: number): string {
  if (min === max) return `${min}p`;
  return `${min}-${max}p`;
}

export function buildAdaptiveContextGreeting(params: {
  userName: string;
  now?: Date;
  todayMood?: string | null;
  upcomingCount: number;
  recentCompletedDaysAgo?: number | null;
  topInterests: string[];
}): {
  headline: string;
  subline: string;
  suggestedQuickMode: HomeEntryMode;
} {
  const now = params.now ?? new Date();
  const hour = now.getHours();
  const day = now.getDay(); // 0=Sun, 5=Fri, 6=Sat
  const first = params.userName.split(' ')[0] || 'there';

  const isWeekendEve = day === 5 && hour >= 16;
  const isWeekend = day === 0 || day === 6;

  if (params.recentCompletedDaysAgo !== null && params.recentCompletedDaysAgo !== undefined && params.recentCompletedDaysAgo >= 5 && params.upcomingCount === 0) {
    return {
      headline: `Quiet week so far, ${first}. Ready for a low-pressure reset?`,
      subline:
        params.topInterests.length > 0
          ? `There are open ${params.topInterests[0].toLowerCase()} & campus picks that take zero prep.`
          : 'Pick whether you want company, new people, or an easy solo plan.',
      suggestedQuickMode: 'just_me',
    };
  }

  if (isWeekendEve && params.upcomingCount === 0) {
    return {
      headline: `Friday evening is wide open, ${first}.`,
      subline:
        params.topInterests.length > 0
          ? `We matched spots around ${params.topInterests.slice(0, 2).join(' & ')} or open groups tonight.`
          : 'Your weekend has open space — lock something with friends or meet a new crew.',
      suggestedQuickMode: 'meet_people',
    };
  }

  if (params.upcomingCount > 0) {
    return {
      headline: `You've got plans lined up, ${first}.`,
      subline: 'Need a pre-hangout icebreaker, a fresh backup spot, or someone to join?',
      suggestedQuickMode: 'with_people',
    };
  }

  if (hour >= 5 && hour < 12) {
    return {
      headline: `Morning, ${first}. Ease into the day cleanly.`,
      subline: 'Coffee walk, quick badminton set, or spontaneous breakfast with your circle.',
      suggestedQuickMode: isWeekend ? 'with_people' : 'just_me',
    };
  }

  if (hour >= 12 && hour < 17) {
    return {
      headline: `Free afternoon window, ${first}?`,
      subline: 'Fancy something outdoors on the lawns, an easy board game, or grabbing a snack?',
      suggestedQuickMode: 'just_me',
    };
  }

  if (hour >= 17 && hour < 22) {
    return {
      headline:
        params.todayMood
          ? `Feeling ${params.todayMood.toLowerCase()} this evening, ${first}.`
          : `Good evening, ${first}. Let's make tonight count.`,
      subline: 'Choose your social mode below and SOCIALISE adapts in real time.',
      suggestedQuickMode: 'with_people',
    };
  }

  return {
    headline: `Late-night hours, ${first}.`,
    subline: 'Late-night coffee spots, cozy lounge games, or quick 10-minute group rounds ready right now.',
    suggestedQuickMode: 'with_people',
  };
}

export function rankAdaptiveRecommendations(params: {
  profile: SocialIntelligenceProfile;
  mode: HomeEntryMode;
  intentPrompt?: string;
  friendProfiles?: Array<{
    id: number;
    name: string;
    interests: string[];
    budgetPreference?: number;
    socialEnergy?: string;
  }>;
  group?: GroupItem | null;
  liveActivities?: ActivitySummary[];
  tempGroups?: TemporaryActivityGroupItem[];
  budgetOverride?: number | null;
  travelScopeOverride?: TravelScope;
  hour?: number;
  excludeTitles?: string[];
  feedbackByKey?: Record<string, RecommendationFeedbackReason>;
}): AdaptiveRecommendationCard[] {
  const {
    profile,
    mode,
    intentPrompt = '',
    friendProfiles = [],
    group = null,
    liveActivities = [],
    tempGroups = [],
    budgetOverride = null,
    travelScopeOverride = 'any',
    hour = new Date().getHours(),
    excludeTitles = [],
    feedbackByKey = {},
  } = params;

  const lowerPrompt = intentPrompt.toLowerCase();
  const promptMentionsBudgetUnder = lowerPrompt.match(/under\s*₹?\s*(\d+)/i);
  const effectiveMaxBudget =
    budgetOverride !== null
      ? budgetOverride
      : promptMentionsBudgetUnder
      ? Number(promptMentionsBudgetUnder[1])
      : /\bfree\b/i.test(lowerPrompt)
      ? 0
      : Math.max(120, profile.preferredSpendingMax);

  const currentSlot: ResolvedTimeSlot = getAutoTimeSlot(
    new Date(new Date().setHours(hour, 0, 0, 0))
  );

  const excludeSet = new Set(excludeTitles.map((t) => t.trim().toLowerCase()));
  const triedSet = new Set(profile.triedActivities.map((t) => t.toLowerCase()));
  const rejectedSet = new Set(profile.rejectedActivities.map((t) => t.toLowerCase()));
  const interestSet = new Set(profile.interests.map((i) => i.toLowerCase()));

  const friendSharedInterests = new Set<string>();
  const interestToMemberNames = new Map<string, string[]>();
  for (const f of friendProfiles) {
    const first = f.name.split(' ')[0];
    for (const intr of f.interests) {
      const lower = intr.toLowerCase();
      if (interestSet.has(lower)) {
        friendSharedInterests.add(lower);
      }
      const existing = interestToMemberNames.get(lower) ?? [];
      if (!existing.includes(first)) interestToMemberNames.set(lower, [...existing, first]);
    }
  }
  if (group) {
    for (const si of group.sharedInterests ?? []) {
      friendSharedInterests.add(si.toLowerCase());
    }
    for (const m of group.members ?? []) {
      if (m.status !== 'active') continue;
      const first = m.name.split(' ')[0];
      for (const intr of m.interests ?? []) {
        const lower = intr.toLowerCase();
        if (interestSet.has(lower)) {
          friendSharedInterests.add(lower);
        }
        const existing = interestToMemberNames.get(lower) ?? [];
        if (first && first !== 'Member' && !existing.includes(first)) {
          interestToMemberNames.set(lower, [...existing, first]);
        }
      }
    }
  }

  const scored: Array<{ score: number; card: AdaptiveRecommendationCard }> = [];

  const promptTokens = lowerPrompt.split(/\s+/).filter((t) => t.length >= 3);
  const isFoodIntent = /\b(hungry|food|eat|chai|dinner|coffee|snack|dhaba|paratha|pizza|waffle|meal)\b/i.test(lowerPrompt);
  const isSportIntent = /\b(competitive|compete|sport|badminton|football|tennis|squash|fitness|active)\b/i.test(lowerPrompt);
  const isAdventureIntent = /\b(adventurous|adventure|explore|trek|trail|ride|travel|shuttle|cycle)\b/i.test(lowerPrompt);
  const isSocialIntent = /\b(social|board|game|music|jam|friends|mingle|party)\b/i.test(lowerPrompt);
  const isQuietIntent = /\b(quiet|low|room|chill|calm|low-pressure|bored)\b/i.test(lowerPrompt);

  // 1. Score temporary activity groups when in meet_people or just_me mode
  if (mode === 'meet_people' || mode === 'just_me') {
    for (const tg of tempGroups) {
      if (tg.status !== 'open') continue;
      if (excludeSet.has(tg.title.toLowerCase())) continue;

      let score = mode === 'meet_people' ? 88 : 44;
      if (interestSet.has(tg.interestTag.toLowerCase())) score += 28;
      const tgHay = `${tg.title} ${tg.interestTag} ${tg.activityType} ${tg.description} ${tg.location}`.toLowerCase();
      for (const tok of promptTokens) {
        if (tgHay.includes(tok)) score += 36;
      }
      const isTgFood = /\b(food|cafe|coffee|chai|dinner|lunch|snack)\b/i.test(tgHay);
      const isTgSport = tg.activityType === 'sports' || /\b(badminton|football|tennis|squash|sport)\b/i.test(tgHay);
      if (isFoodIntent) {
        score += isTgFood ? 55 : -35;
      }
      if (isSportIntent) {
        score += isTgSport ? 50 : -15;
      }
      if (tg.skillLevel === 'beginner' || tg.openToNewcomers) {
        score += mode === 'just_me' ? 20 : 16;
      }
      if (profile.opennessToNewPeople === 'low' && mode === 'meet_people') score -= 8;
      if (profile.opennessToNewPeople === 'high') score += 12;

      const sugKey = `temp-group-${tg.id}`;
      if (profile.learnedWeights[`skip:${sugKey}`]) score += profile.learnedWeights[`skip:${sugKey}`];

      const reasons: string[] = [];
      const logicReasons: RecommendationLogicReason[] = [];
      if (interestSet.has(tg.interestTag.toLowerCase())) {
        reasons.push(`Matches your ${tg.interestTag} interest`);
        logicReasons.push({
          factor: 'Interest Alignment',
          detail: `Matches your ${tg.interestTag} interest via an open table.`,
        });
      } else {
        logicReasons.push({
          factor: 'Activity-First Discovery',
          detail: `Structured ${tg.interestTag} session so conversation flows naturally around doing something.`,
        });
      }
      if (tg.skillLevel === 'beginner') {
        reasons.push('beginner-friendly & low pressure');
        logicReasons.push({
          factor: 'Social Comfort',
          detail: `Marked ${tg.skillLevel}-friendly (${tg.approvedCount + 1}/${tg.maxMembers} joined) so showing up solo feels easy.`,
        });
      } else {
        reasons.push(`${tg.approvedCount + 1}/${tg.maxMembers} spots filled`);
        logicReasons.push({
          factor: 'Live Group Fit',
          detail: `${tg.approvedCount + 1}/${tg.maxMembers} seats filled with ${tg.creatorName.split(' ')[0]} hosting.`,
        });
      }
      logicReasons.push({
        factor: 'Cost & Proximity',
        detail: `Free to join right at ${tg.location} (${tg.dateTimeLabel}).`,
      });

      const tgCat = tg.activityType === 'sports' ? 'Sports' : tg.interestTag || 'Social';
      scored.push({
        score,
        card: {
          id: sugKey,
          suggestionKey: sugKey,
          title: tg.title,
          description:
            tg.description ||
            `Activity-first ${tg.interestTag} meetup hosted by ${tg.creatorName.split(' ')[0]} (${tg.skillLevel}).`,
          category: tgCat,
          location: tg.location,
          estimatedBudget: 0,
          durationMinutes: 60,
          suggestedTimeSlot: currentSlot,
          isOffCampus: false,
          moodTags: ['social', tg.skillLevel],
          whyItFits: reasons.join(' · '),
          logicReasons,
          imageUrl: CATEGORY_DEFAULT_IMAGES[tgCat] || CATEGORY_DEFAULT_IMAGES.Sports,
          starterTip: `Hosted by ${tg.creatorName.split(' ')[0]} (${tg.dateTimeLabel})`,
          bestWindow: tg.dateTimeLabel,
          idealGroupSize: `2-${tg.maxMembers}p`,
          source: 'temp_group',
          tempGroupId: tg.id,
          myFeedback: feedbackByKey[sugKey] ?? null,
        },
      });
    }
  }

  // 2. Score real upcoming open campus activities for meet_people / just_me
  for (const act of liveActivities) {
    if (act.status !== 'upcoming' || !act.openToNewPeople) continue;
    if (act.budgetPerPerson > effectiveMaxBudget) continue;
    if (excludeSet.has(act.title.toLowerCase())) continue;

    let score = mode === 'meet_people' ? 72 : 34;
    if (interestSet.has(act.category.toLowerCase())) score += 26;
    const actHay = `${act.title} ${act.category} ${act.description} ${act.location}`.toLowerCase();
    for (const tok of promptTokens) {
      if (actHay.includes(tok)) score += 30;
    }
    const sugKey = `live-act-${act.id}`;
    const catWeight = profile.learnedWeights[`cat:${act.category}`] ?? 0;
    score += catWeight;

    const liveLogic: RecommendationLogicReason[] = [
      {
        factor: 'Live Momentum',
        detail: `${act.participantCount}/${act.maxParticipants} already going with ${act.organiserName.split(' ')[0]} (${act.date} · ${act.time}).`,
      },
      {
        factor: 'Budget & Spot',
        detail:
          act.budgetPerPerson > 0
            ? `₹${act.budgetPerPerson}/person fits your ₹${effectiveMaxBudget} limit at ${act.location}.`
            : `₹0 open hangout at ${act.location}.`,
      },
      {
        factor: catWeight > 0 ? 'Learned Taste' : 'Interest Fit',
        detail:
          catWeight > 0
            ? `Boosted because you previously loved ${act.category} plans.`
            : `Fits ${act.category} hangouts open to welcoming new faces.`,
      },
    ];

    scored.push({
      score,
      card: {
        id: sugKey,
        suggestionKey: sugKey,
        title: act.title,
        description: act.description,
        category: act.category,
        location: act.location,
        estimatedBudget: act.budgetPerPerson,
        durationMinutes: 60,
        suggestedTimeSlot: (act.timeSlot as ResolvedTimeSlot) || currentSlot,
        isOffCampus: Boolean(act.isOffCampus),
        moodTags: act.moodTags ?? [],
        whyItFits: `Live plan with ${act.participantCount}/${act.maxParticipants} going`,
        logicReasons: liveLogic,
        imageUrl: act.imageUrl || CATEGORY_DEFAULT_IMAGES[act.category] || CATEGORY_DEFAULT_IMAGES.Food,
        starterTip: `Organised by ${act.organiserName.split(' ')[0]} · ${act.date} ${act.time}`,
        bestWindow: `${act.date} · ${act.time}`,
        idealGroupSize: `${act.maxParticipants}p max`,
        source: 'live_activity',
        liveActivityId: act.id,
        myFeedback: feedbackByKey[sugKey] ?? null,
      },
    });
  }

  // 3. Score curated suggestions with full 14-dimension profile + feedback learning
  for (const s of CURATED_SUGGESTIONS) {
    if (excludeSet.has(s.title.toLowerCase())) continue;
    if (s.estimatedBudget > effectiveMaxBudget + 20) continue;
    if (travelScopeOverride === 'campus_only' && s.isOffCampus) continue;
    if (travelScopeOverride === 'sonipat_nearby' && s.travelScope === 'delhi_ncr') continue;

    let score = 20;
    const reasons: string[] = [];

    // Category learned weights & rejections
    const catWeight = profile.learnedWeights[`cat:${s.category}`] ?? 0;
    score += catWeight;
    if (triedSet.has(s.title.toLowerCase()) || profile.learnedWeights[`tried:${s.id}`]) {
      score -= 35; // Novelty decay for already-done suggestions
    }
    if (rejectedSet.has(s.title.toLowerCase()) || profile.learnedWeights[`skip:${s.id}`]) {
      score -= 40;
    }

    // Off-campus sensitivity learned from "Too far"
    if (s.isOffCampus && (profile.learnedWeights['pref:on_campus_bias'] ?? 0) > 0) {
      score -= profile.learnedWeights['pref:on_campus_bias'];
    }

    // Budget alignment
    if (s.estimatedBudget <= effectiveMaxBudget) {
      score += 14;
      if (s.estimatedBudget <= 120) {
        score += 6;
      }
    }

    // Individual interest match
    const matchedInts = s.relatedInterests.filter((ri) => interestSet.has(ri.toLowerCase()));
    if (matchedInts.length > 0) {
      score += matchedInts.length * 16;
      reasons.push(`Matches ${matchedInts[0]}`);
    }

    // Shared friend / squad compatibility match
    if (mode === 'with_people') {
      const sharedMatches = s.relatedInterests.filter((ri) =>
        friendSharedInterests.has(ri.toLowerCase())
      );
      if (sharedMatches.length > 0) {
        score += sharedMatches.length * 18;
        if (friendProfiles.length === 1) {
          reasons.push(`You & ${friendProfiles[0].name.split(' ')[0]} share ${sharedMatches[0]}`);
        } else if (group) {
          reasons.push(`Shared ${group.name} interest in ${sharedMatches[0]}`);
        }
      }
      if (group) {
        const gSize = Math.max(2, group.members.filter((m) => m.status === 'active').length);
        if (gSize >= s.minGroupSize && gSize <= s.maxGroupSize) score += 12;
      }
    }

    // Solo / Just Me: low-pressure & zero-embarrassment weighting
    if (mode === 'just_me') {
      if (s.energyLevel === 'low' || s.audienceType === 'both') score += 14;
      if (!s.isOffCampus && (s.durationMinutes ?? 60) <= 60) {
        score += 12;
        reasons.push('Low-pressure & right nearby');
      }
    }

    // Meet People: open group & interactive activity weighting
    if (mode === 'meet_people') {
      if (s.audienceType === 'new_people' || s.audienceType === 'both') score += 14;
      if (s.category === 'Sports' || s.category === 'Gaming' || s.category === 'Music & Arts') {
        score += 10;
        if (reasons.length === 0) reasons.push('Easy activity-first icebreaker');
      }
    }

    // Social energy & environment & competitive vs relaxed
    const env = inferEnvironment(s);
    if (profile.preferredEnvironments.includes(env)) score += 8;
    if (profile.socialEnergy === 'introverted' && (s.maxGroupSize <= 8 || s.energyLevel === 'low')) {
      score += 10;
    } else if (profile.socialEnergy === 'extroverted' && s.maxGroupSize >= 6) {
      score += 10;
    }

    if (profile.competitiveVsRelaxed === 'competitive' && s.moodTags.includes('competitive')) {
      score += 14;
      if (reasons.length < 2) reasons.push('Fits your competitive streak');
    } else if (profile.competitiveVsRelaxed === 'relaxed' && (s.moodTags.includes('chill') || s.moodTags.includes('relaxed'))) {
      score += 14;
      if (reasons.length < 2) reasons.push('Relaxed pace');
    }

    // Time slot fit
    if (s.suitableTimeSlots.includes(currentSlot)) score += 10;

    // Prompt intent keyword boost (very important for fast targeted intents)
    if (lowerPrompt.trim()) {
      const tokens = lowerPrompt.split(/\s+/).filter((t) => t.length >= 3);
      for (const tok of tokens) {
        const hay = `${s.title} ${s.category} ${s.description} ${s.moodTags.join(' ')} ${s.relatedInterests.join(' ')}`.toLowerCase();
        if (hay.includes(tok)) score += 16;
      }
      if (isSportIntent && (s.category === 'Sports' || s.category === 'Gaming' || s.moodTags.includes('competitive'))) {
        score += 50;
      } else if (isSportIntent && s.category !== 'Sports' && s.category !== 'Gaming') {
        score -= 10;
      }
      if (/\b(cheap|budget|under|free)\b/i.test(lowerPrompt) && s.estimatedBudget <= 150) {
        score += 24;
      }
      if (isFoodIntent && (s.category === 'Food' || s.category === 'Cafes' || s.moodTags.includes('hungry'))) {
        score += 62;
      } else if (isFoodIntent) {
        score -= 22;
      }
      if (isAdventureIntent && (s.category === 'Outdoors & Travel' || s.moodTags.includes('adventurous') || s.moodTags.includes('explore'))) {
        score += 50;
      }
      if (isSocialIntent && (s.category === 'Gaming' || s.category === 'Music & Arts' || s.moodTags.includes('social'))) {
        score += 42;
      }
      if (isQuietIntent && (s.energyLevel === 'low' || s.moodTags.includes('bored') || s.moodTags.includes('chill'))) {
        score += 30;
      }
      if (/\b(new|fresh|bored|different|surprise)\b/i.test(lowerPrompt) && !triedSet.has(s.title.toLowerCase())) {
        score += 18;
      }
    }

    if (reasons.length === 0) {
      reasons.push(
        s.estimatedBudget === 0
          ? 'Free local pick matching your current window'
          : `Within your ₹${effectiveMaxBudget} comfort range`
      );
    }

    const logicReasons: RecommendationLogicReason[] = [];
    const sharedMatches = s.relatedInterests.filter((ri) =>
      friendSharedInterests.has(ri.toLowerCase())
    );
    const matchingMembers = Array.from(
      new Set(
        s.relatedInterests.flatMap((ri) => interestToMemberNames.get(ri.toLowerCase()) ?? [])
      )
    );
    if (mode === 'with_people' && (sharedMatches.length > 0 || matchingMembers.length > 0)) {
      const targetWho =
        friendProfiles.length === 1
          ? `you & ${friendProfiles[0].name.split(' ')[0]}`
          : matchingMembers.length > 0
          ? `${matchingMembers.slice(0, 2).join(', ')} & you`
          : group?.name || 'your circle';
      logicReasons.push({
        factor: 'Crew Compatibility',
        detail: `High overlap in ${
          sharedMatches.length > 0 ? sharedMatches.join(' & ') : s.category
        } across ${targetWho}.`,
      });
    } else if (matchedInts.length > 0) {
      logicReasons.push({
        factor: 'Interest Match',
        detail: `Ranks higher because you selected ${matchedInts.join(' & ')} in your profile.`,
      });
    } else if (intentPrompt.trim()) {
      logicReasons.push({
        factor: 'Prompt Intent',
        detail: `Matched directly to "${intentPrompt.trim().slice(0, 44)}" (${s.category}).`,
      });
    } else {
      logicReasons.push({
        factor: mode === 'just_me' ? 'Zero-Friction Pick' : 'Social Fit',
        detail:
          mode === 'just_me'
            ? `Designed for an easy, zero-awkwardness break right nearby.`
            : `Strong ${s.category.toLowerCase()} format for ${formatGroupSizeRange(s.minGroupSize, s.maxGroupSize)} people.`,
      });
    }

    logicReasons.push({
      factor: 'Budget & Distance',
      detail:
        s.estimatedBudget === 0
          ? `Costs ₹0 and takes place at ${s.locationPreference}.`
          : `₹${s.estimatedBudget}/person fits inside your ₹${effectiveMaxBudget} cap (${
              s.isOffCampus ? 'short ride away' : 'walkable nearby'
            }).`,
    });

    const paceNote =
      profile.competitiveVsRelaxed === 'competitive' && s.moodTags.includes('competitive')
        ? 'Competitive energy match'
        : profile.competitiveVsRelaxed === 'relaxed' &&
          (s.moodTags.includes('chill') || s.moodTags.includes('relaxed'))
        ? 'Matches your relaxed pace'
        : `${s.energyLevel || 'balanced'} energy`;
    logicReasons.push({
      factor: 'Timing & Energy',
      detail: `${
        s.suitableTimeSlots.includes(currentSlot)
          ? `Ideal for this ${currentSlot} slot`
          : `Flexible ~${s.durationMinutes ?? 60} min session`
      } · ${paceNote} (${s.indoorOrOutdoor || 'nearby'}).`,
    });

    if (catWeight > 0) {
      logicReasons.push({
        factor: 'Learned From Feedback',
        detail: `Boosted because you previously loved ${s.category} ideas.`,
      });
    } else if ((profile.learnedWeights['pref:on_campus_bias'] ?? 0) > 0 && !s.isOffCampus) {
      logicReasons.push({
        factor: 'Distance Preference',
        detail: `Prioritised walkable spots because you flagged longer rides as too far.`,
      });
    } else if (
      (profile.learnedWeights['pref:budget_conscious'] ?? 0) > 0 &&
      s.estimatedBudget <= 150
    ) {
      logicReasons.push({
        factor: 'Learned Budget Sensitivity',
        detail: `Kept low-cost after you flagged pricier outings earlier.`,
      });
    } else if (!triedSet.has(s.title.toLowerCase())) {
      logicReasons.push({
        factor: 'Fresh Discovery',
        detail: `Fresh option you haven't logged or skipped recently.`,
      });
    }

    scored.push({
      score,
      card: {
        id: s.id,
        suggestionKey: s.id,
        title: s.title,
        description: s.description,
        category: s.category,
        location: s.locationPreference,
        estimatedBudget: s.estimatedBudget,
        durationMinutes: s.durationMinutes ?? 60,
        suggestedTimeSlot: currentSlot,
        isOffCampus: s.isOffCampus,
        moodTags: s.moodTags,
        whyItFits: reasons.slice(0, 2).join(' · '),
        logicReasons,
        imageUrl: s.imageUrl || CATEGORY_DEFAULT_IMAGES[s.category] || CATEGORY_DEFAULT_IMAGES.Food,
        starterTip: s.funKit?.makeItFunTips?.[0] || 'Keep it light and show up!',
        bestWindow: formatConciergeBestWindow(currentSlot, s.durationMinutes ?? 60, s.isOffCampus),
        idealGroupSize: formatGroupSizeRange(s.minGroupSize, s.maxGroupSize),
        source: 'curated',
        myFeedback: feedbackByKey[s.id] ?? null,
      },
    });
  }

  const sorted = scored.sort((a, b) => b.score - a.score);
  const picked: AdaptiveRecommendationCard[] = [];
  const usedCats = new Set<string>();
  for (const item of sorted) {
    if (picked.length >= 3) break;
    // Encourage visual & category variety unless fewer than 3 distinct categories exist high up
    if (usedCats.has(item.card.category) && sorted.some((cand) => !usedCats.has(cand.card.category) && cand.score >= item.score - 22 && !picked.some((p) => p.suggestionKey === cand.card.suggestionKey))) {
      continue;
    }
    picked.push(item.card);
    usedCats.add(item.card.category);
  }
  for (const item of sorted) {
    if (picked.length >= 3) break;
    if (!picked.some((p) => p.suggestionKey === item.card.suggestionKey)) {
      picked.push(item.card);
    }
  }
  return picked.slice(0, 3);
}

export function computeFriendCompatibility(params: {
  me: SocialIntelligenceProfile;
  friend: {
    id: number;
    name: string;
    interests: string[];
    budgetPreference?: number;
    socialEnergy?: string;
  };
  sharedHangoutsCount: number;
}): FriendCompatibilityInsight {
  const { me, friend, sharedHangoutsCount } = params;
  const myInt = new Set(me.interests.map((x) => x.toLowerCase()));
  const sharedInterests = friend.interests.filter((x) => myInt.has(x.toLowerCase()));

  let score = sharedInterests.length * 22 + Math.min(25, sharedHangoutsCount * 8);
  if (friend.socialEnergy && friend.socialEnergy === me.socialEnergy) score += 15;
  if (
    typeof friend.budgetPreference === 'number' &&
    Math.abs(friend.budgetPreference - me.preferredSpendingMax) <= 150
  ) {
    score += 12;
  }
  const boundedScore = Math.min(98, Math.max(sharedInterests.length > 0 ? 45 : 20, score));

  let summaryLine = `You and ${friend.name.split(' ')[0]} haven't hung out on SOCIALISE yet.`;
  if (sharedInterests.length >= 2 && sharedHangoutsCount === 0) {
    summaryLine = `You're both into ${sharedInterests.slice(0, 2).join(' & ')} — try a quick game or chai together.`;
  } else if (sharedInterests.length === 1) {
    summaryLine = `Shared interest in ${sharedInterests[0]}${sharedHangoutsCount > 0 ? ` · ${sharedHangoutsCount} past hangouts` : ''}.`;
  } else if (sharedHangoutsCount > 0) {
    summaryLine = `${sharedHangoutsCount} hangout${sharedHangoutsCount === 1 ? '' : 's'} together so far.`;
  }

  return {
    friendId: friend.id,
    friendName: friend.name,
    sharedInterests,
    sharedHangoutsCount,
    compatibilityScore: boundedScore,
    summaryLine,
  };
}

export function computeSquadChemistry(params: {
  group: GroupItem;
  memberBudgets: number[];
  memberEnergies: string[];
  gamesPlayed: number;
  challengesCompleted: number;
  memoriesCount: number;
  rejectedCategories: string[];
}): SquadChemistrySummary {
  const {
    group,
    memberBudgets,
    memberEnergies,
    gamesPlayed,
    challengesCompleted,
    memoriesCount,
    rejectedCategories,
  } = params;

  const activeMembers = group.members.filter((m) => m.status === 'active');
  const interestCounts = new Map<string, number>();
  for (const m of activeMembers) {
    for (const intr of m.interests ?? []) {
      interestCounts.set(intr, (interestCounts.get(intr) ?? 0) + 1);
    }
  }
  const sharedInterests =
    group.sharedInterests.length > 0
      ? group.sharedInterests.slice(0, 4)
      : Array.from(interestCounts.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 4)
          .map(([k]) => k);

  const completed = group.activities.filter((a) => a.status === 'completed');
  const catCounts = new Map<string, number>();
  for (const act of group.activities) {
    catCounts.set(act.category, (catCounts.get(act.category) ?? 0) + 1);
  }
  const favouriteActivities = Array.from(catCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([c]) => c);

  const budgets = [
    ...memberBudgets.filter((b) => b >= 0),
    ...group.activities.map((a) => a.budgetPerPerson).filter((b) => b >= 0),
  ];
  const averageBudget =
    budgets.length > 0
      ? Math.round(budgets.reduce((sum, v) => sum + v, 0) / budgets.length)
      : 250;

  const energyCounts = new Map<string, number>();
  for (const e of memberEnergies) {
    energyCounts.set(e, (energyCounts.get(e) ?? 0) + 1);
  }
  const preferredEnergy =
    Array.from(energyCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ||
    group.defaultMood ||
    'Balanced & Social';

  const triedTitles = new Set(group.activities.map((a) => a.title.toLowerCase()));
  const freshPick =
    CURATED_SUGGESTIONS.find(
      (c) =>
        !triedTitles.has(c.title.toLowerCase()) &&
        !rejectedCategories.includes(c.category) &&
        c.estimatedBudget <= averageBudget + 100
    ) || CURATED_SUGGESTIONS[0];

  return {
    groupId: group.id,
    groupName: group.name,
    sharedInterests,
    favouriteActivities: favouriteActivities.length > 0 ? favouriteActivities : sharedInterests.slice(0, 2),
    averageBudget,
    typicalGroupSize: Math.max(2, activeMembers.length),
    preferredEnergy,
    hangoutsCompleted: completed.length,
    gamesPlayed,
    challengesCompleted,
    memoriesCreated: memoriesCount,
    topPastHangouts: completed.slice(0, 3).map((a) => a.title),
    avoidedCategories: Array.from(new Set(rejectedCategories)).slice(0, 3),
    nextNewSuggestion: {
      title: freshPick.title,
      category: freshPick.category,
      reason: `Fresh ${freshPick.category} pick under ₹${averageBudget + 100} that ${group.name} hasn't logged yet.`,
    },
  };
}

export function computeSocialMomentum(params: {
  activitiesCompleted: number;
  activitiesTotal: number;
  connectedFriendsCount: number;
  gamesPlayedCount: number;
  challengesCompletedCount: number;
  memoriesCount: number;
  distinctCategoriesCount: number;
  topSquadName: string | null;
  favouriteExperiences: string[];
  newInterestsDiscovered: string[];
  userInterests: string[];
}): SocialWrappedSummary {
  const badges: SocialAchievementBadge[] = [
    {
      key: 'first_hangout',
      title: 'First Hangout',
      description: 'Complete or host your first hangout.',
      unlocked: params.activitiesTotal >= 1,
      progressCurrent: Math.min(1, params.activitiesTotal),
      progressTarget: 1,
    },
    {
      key: 'first_new_friend',
      title: 'First New Friend',
      description: 'Make your first mutual connection.',
      unlocked: params.connectedFriendsCount >= 1,
      progressCurrent: Math.min(1, params.connectedFriendsCount),
      progressTarget: 1,
    },
    {
      key: 'game_night_champion',
      title: 'Game Night Champion',
      description: 'Play at least 3 social games or trivia rounds.',
      unlocked: params.gamesPlayedCount >= 3,
      progressCurrent: Math.min(3, params.gamesPlayedCount),
      progressTarget: 3,
    },
    {
      key: 'campus_explorer',
      title: 'Local Explorer',
      description: 'Try activities across 3 or more distinct categories.',
      unlocked: params.distinctCategoriesCount >= 3,
      progressCurrent: Math.min(3, params.distinctCategoriesCount),
      progressTarget: 3,
    },
    {
      key: 'spontaneous_squad',
      title: 'Spontaneous Squad',
      description: 'Complete at least 2 real-world social challenges.',
      unlocked: params.challengesCompletedCount >= 2,
      progressCurrent: Math.min(2, params.challengesCompletedCount),
      progressTarget: 2,
    },
    {
      key: 'five_new_experiences',
      title: 'Five New Experiences',
      description: 'Log 5 total hangouts, games, or challenges.',
      unlocked: params.activitiesTotal + params.challengesCompletedCount >= 5,
      progressCurrent: Math.min(5, params.activitiesTotal + params.challengesCompletedCount),
      progressTarget: 5,
    },
    {
      key: 'social_connector',
      title: 'The Social Connector',
      description: 'Build 3+ mutual friendships.',
      unlocked: params.connectedFriendsCount >= 3,
      progressCurrent: Math.min(3, params.connectedFriendsCount),
      progressTarget: 3,
    },
  ];

  const userIntLower = new Set(params.userInterests.map((i) => i.toLowerCase()));
  const nextWeekPicks = CURATED_SUGGESTIONS.filter((c) =>
    c.relatedInterests.some((ri) => userIntLower.has(ri.toLowerCase()))
  );
  const finalNext = (nextWeekPicks.length >= 2 ? nextWeekPicks : CURATED_SUGGESTIONS)
    .slice(0, 3)
    .map((c) => ({
      title: c.title,
      category: c.category,
      whyItFits: `Matches your ${c.relatedInterests[0] || c.category} interest (${c.estimatedBudget === 0 ? 'Free' : `₹${c.estimatedBudget}`})`,
    }));

  return {
    periodLabel: 'This Season on SOCIALISE',
    activitiesTriedCount: Math.max(params.activitiesCompleted, params.activitiesTotal),
    newPeopleMetCount: params.connectedFriendsCount,
    gamesPlayedCount: params.gamesPlayedCount,
    challengesCompletedCount: params.challengesCompletedCount,
    memoriesCreatedCount: params.memoriesCount,
    topSquadName: params.topSquadName,
    newInterestsDiscovered: params.newInterestsDiscovered.slice(0, 5),
    favouriteExperiences: params.favouriteExperiences.slice(0, 5),
    recommendedNextWeek: finalNext,
    badges,
  };
}
