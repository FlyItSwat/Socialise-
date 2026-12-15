import {
  type AudienceFilter,
  CURATED_SUGGESTIONS,
  type CuratedSuggestion,
  type GroupSizeFilter,
  type TimeSlot,
} from '../shared/constants.ts';

export interface RecommendationCriteria {
  selectedMoods: string[];
  userInterests: string[];
  preferredCategories: string[];
  maxBudget: number | null;
  timeSlot: TimeSlot;
  category: string;
  groupSize: GroupSizeFilter;
  locationQuery: string;
  audience: AudienceFilter;
  userUniversityId?: number | null;
}

export interface ScoredCuratedRecommendation extends CuratedSuggestion {
  score: number;
  matchReasons: string[];
}

export interface LiveActivityInput {
  id: number;
  title: string;
  description: string;
  category: string;
  moodTags: string[];
  date: string;
  time: string;
  timeSlot: string;
  location: string;
  universityId: number | null;
  budgetPerPerson: number;
  maxParticipants: number;
  participantCount: number;
  visibility: string;
  joinPolicy: string;
  openToNewPeople: boolean;
  status: string;
  activityType?: string;
  skillLevel?: string | null;
  partnerOfferId?: number | null;
  imageUrl: string | null;
  organiserId: number;
  organiserName: string;
  organiserUsername: string;
  organiserAvatar: string | null;
  universityName: string | null;
  groupId: number | null;
  isParticipant: boolean;
  hasPendingRequest: boolean;
  hasPendingInvite: boolean;
  pendingInviteId?: number | null;
}

export interface ScoredLiveActivity extends LiveActivityInput {
  score: number;
  matchReasons: string[];
}

function matchesGroupSize(minSize: number, maxSize: number, filter: GroupSizeFilter): boolean {
  if (filter === 'any') return true;
  if (filter === 'duo') return minSize <= 3;
  if (filter === 'small') return maxSize >= 3 && minSize <= 6;
  if (filter === 'squad') return maxSize >= 7;
  return true;
}

function matchesAudience(
  audienceType: 'friends' | 'new_people' | 'both',
  filter: AudienceFilter
): boolean {
  if (filter === 'all') return true;
  if (audienceType === 'both') return true;
  return audienceType === filter;
}

export function scoreCuratedSuggestion(
  item: CuratedSuggestion,
  criteria: RecommendationCriteria
): ScoredCuratedRecommendation | null {
  if (criteria.category && criteria.category !== 'All' && item.category !== criteria.category) {
    return null;
  }
  if (criteria.maxBudget !== null && item.estimatedBudget > criteria.maxBudget) {
    return null;
  }
  if (criteria.timeSlot !== 'any' && item.suggestedTimeSlot !== criteria.timeSlot) {
    return null;
  }
  if (!matchesGroupSize(item.minGroupSize, item.maxGroupSize, criteria.groupSize)) {
    return null;
  }
  if (!matchesAudience(item.audienceType, criteria.audience)) {
    return null;
  }
  if (
    criteria.locationQuery.trim() &&
    !item.locationPreference.toLowerCase().includes(criteria.locationQuery.trim().toLowerCase()) &&
    !item.title.toLowerCase().includes(criteria.locationQuery.trim().toLowerCase())
  ) {
    return null;
  }

  let score = 10;
  const matchReasons: string[] = [];
  const moods = criteria.selectedMoods;

  if (moods.length > 0) {
    if (moods.includes('surprise')) {
      // Deterministic surprise boost favoring spontaneous / outdoor / social picks
      const surpriseBoost = item.moodTags.includes('adventurous') || item.moodTags.includes('outgoing') ? 28 : 18;
      score += surpriseBoost;
      matchReasons.push('Spontaneous pick');
    }
    const matchedMoods = moods.filter((m) => m !== 'surprise' && item.moodTags.includes(m));
    if (matchedMoods.length > 0) {
      score += matchedMoods.length * 40;
      matchReasons.push(`Matches ${matchedMoods[0]} vibe`);
    }
  }

  const lowerInterests = criteria.userInterests.map((i) => i.toLowerCase());
  const interestMatches = item.relatedInterests.filter((ri) =>
    lowerInterests.includes(ri.toLowerCase())
  );
  if (interestMatches.length > 0) {
    score += interestMatches.length * 18;
    matchReasons.push(`Fits ${interestMatches[0]}`);
  }

  if (criteria.preferredCategories.includes(item.category)) {
    score += 14;
  }

  if (criteria.maxBudget !== null) {
    if (item.estimatedBudget <= criteria.maxBudget * 0.75) {
      score += 15;
    } else {
      score += 8;
    }
  } else if (item.estimatedBudget <= 250) {
    score += 8;
  }

  if (criteria.timeSlot !== 'any' && item.suggestedTimeSlot === criteria.timeSlot) {
    score += 14;
  }

  if (criteria.audience === 'new_people' && item.audienceType === 'new_people') {
    score += 16;
    matchReasons.push('Great for meeting new people');
  } else if (criteria.audience === 'friends' && item.audienceType === 'friends') {
    score += 16;
    matchReasons.push('Built for your circle');
  }

  return {
    ...item,
    score,
    matchReasons: matchReasons.slice(0, 2),
  };
}

export function rankCuratedRecommendations(
  criteria: RecommendationCriteria,
  suggestions: CuratedSuggestion[] = CURATED_SUGGESTIONS
): ScoredCuratedRecommendation[] {
  const scored = suggestions
    .map((item) => scoreCuratedSuggestion(item, criteria))
    .filter((item): item is ScoredCuratedRecommendation => item !== null);

  return scored.sort((a, b) => b.score - a.score || a.estimatedBudget - b.estimatedBudget);
}

export function filterAndRankLiveActivities(
  activities: LiveActivityInput[],
  criteria: RecommendationCriteria
): ScoredLiveActivity[] {
  const results: ScoredLiveActivity[] = [];

  for (const act of activities) {
    if (act.status !== 'upcoming') continue;
    if (criteria.category && criteria.category !== 'All' && act.category !== criteria.category) {
      continue;
    }
    if (criteria.maxBudget !== null && act.budgetPerPerson > criteria.maxBudget) {
      continue;
    }
    if (criteria.timeSlot !== 'any' && act.timeSlot !== criteria.timeSlot) {
      continue;
    }
    if (!matchesGroupSize(2, act.maxParticipants, criteria.groupSize)) {
      continue;
    }
    if (criteria.audience === 'new_people' && !act.openToNewPeople) {
      continue;
    }
    if (criteria.audience === 'friends' && act.visibility === 'open_everyone' && act.openToNewPeople) {
      continue;
    }
    if (
      criteria.locationQuery.trim() &&
      !act.location.toLowerCase().includes(criteria.locationQuery.trim().toLowerCase()) &&
      !act.title.toLowerCase().includes(criteria.locationQuery.trim().toLowerCase()) &&
      !(act.universityName || '').toLowerCase().includes(criteria.locationQuery.trim().toLowerCase())
    ) {
      continue;
    }

    let score = 20;
    const matchReasons: string[] = [];

    if (criteria.userUniversityId && act.universityId === criteria.userUniversityId) {
      score += 22;
      matchReasons.push('Same campus');
    }

    const moods = criteria.selectedMoods;
    if (moods.length > 0) {
      if (moods.includes('surprise')) {
        score += 15;
      }
      const matched = moods.filter((m) => m !== 'surprise' && act.moodTags.includes(m));
      if (matched.length > 0) {
        score += matched.length * 36;
        matchReasons.push(`Matches ${matched[0]} mood`);
      }
    }

    const lowerInterests = criteria.userInterests.map((i) => i.toLowerCase());
    if (lowerInterests.some((i) => act.category.toLowerCase().includes(i) || i.includes(act.category.toLowerCase()))) {
      score += 18;
      matchReasons.push('Matches your interests');
    }

    if (criteria.preferredCategories.includes(act.category)) {
      score += 12;
    }

    const openSeats = Math.max(0, act.maxParticipants - act.participantCount);
    if (openSeats > 0) {
      score += 8;
    }

    results.push({
      ...act,
      score,
      matchReasons: matchReasons.slice(0, 2),
    });
  }

  return results.sort((a, b) => b.score - a.score || a.id - b.id);
}
