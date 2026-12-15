import { CURATED_SUGGESTIONS, type CuratedSuggestion, type TimeSlot } from '../shared/constants.ts';
import type { LiveActivityInput } from './recommendations.ts';
import { expandMoodSynonyms, formatDurationLabel } from './decideEngine.ts';

export interface GroupMemberPreference {
  userId: number;
  name: string;
  interests: string[];
  preferredCategories: string[];
  budgetPreference: number;
  availabilitySlots: string[];
  universityId?: number | null;
}

export interface GroupRecommendationInput {
  members: GroupMemberPreference[];
  mood: string;
  timeSlot: TimeSlot;
  maxBudgetOverride: number | null;
}

export interface GroupRecommendedPlan {
  id: string;
  source: 'curated' | 'live';
  liveActivityId?: number;
  title: string;
  description: string;
  category: string;
  estimatedBudget: number;
  suggestedTimeLabel: string;
  suggestedTimeSlot: string;
  locationPreference: string;
  durationLabel?: string;
  isOffCampus?: boolean;
  imageUrl: string | null;
  collectiveScore: number;
  matchedMembers: string[];
  memberMatchRatio: number; // 0..100
  reasons: string[];
  curatedTemplate?: CuratedSuggestion;
}

export interface GroupCollectiveSummary {
  memberCount: number;
  comfortableBudgetCap: number;
  topInterests: string[];
  sharedCategories: string[];
  sharedAvailability: string[];
}

export function summarizeGroupPreferences(
  members: GroupMemberPreference[],
  maxBudgetOverride: number | null
): GroupCollectiveSummary {
  if (members.length === 0) {
    return {
      memberCount: 0,
      comfortableBudgetCap: maxBudgetOverride ?? 300,
      topInterests: [],
      sharedCategories: [],
      sharedAvailability: ['evening'],
    };
  }

  const budgets = members
    .map((m) => Number(m.budgetPreference) || 300)
    .sort((a, b) => a - b);
  // Group-friendly budget uses the lower quartile/minimum + slight 15% stretch so nobody feels priced out
  const conservativeCap = Math.round(budgets[0] * 1.15);
  const comfortableBudgetCap =
    maxBudgetOverride !== null ? maxBudgetOverride : Math.max(100, conservativeCap);

  const interestCounts = new Map<string, number>();
  const categoryCounts = new Map<string, number>();
  const availCounts = new Map<string, number>();

  for (const m of members) {
    for (const interest of new Set(m.interests || [])) {
      interestCounts.set(interest, (interestCounts.get(interest) ?? 0) + 1);
    }
    for (const cat of new Set(m.preferredCategories || [])) {
      categoryCounts.set(cat, (categoryCounts.get(cat) ?? 0) + 1);
    }
    for (const slot of new Set(m.availabilitySlots || ['evening'])) {
      availCounts.set(slot, (availCounts.get(slot) ?? 0) + 1);
    }
  }

  const topInterests = Array.from(interestCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 4)
    .map(([name]) => name);

  const sharedCategories = Array.from(categoryCounts.entries())
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 3)
    .map(([name]) => name);

  const sharedAvailability = Array.from(availCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3)
    .map(([slot]) => slot);

  return {
    memberCount: members.length,
    comfortableBudgetCap,
    topInterests,
    sharedCategories,
    sharedAvailability,
  };
}

export function computeGroupRecommendations(
  input: GroupRecommendationInput,
  liveActivities: LiveActivityInput[] = [],
  suggestions: CuratedSuggestion[] = CURATED_SUGGESTIONS
): {
  summary: GroupCollectiveSummary;
  recommendations: GroupRecommendedPlan[];
} {
  const summary = summarizeGroupPreferences(input.members, input.maxBudgetOverride);
  const results: GroupRecommendedPlan[] = [];
  const memberCount = Math.max(1, input.members.length);
  const moodSyns = input.mood && input.mood !== 'any' ? expandMoodSynonyms(input.mood) : [];

  // 1. Score curated templates against the whole group
  for (const item of suggestions) {
    if (
      input.timeSlot !== 'any' &&
      item.suggestedTimeSlot !== input.timeSlot &&
      !item.suitableTimeSlots.includes(input.timeSlot)
    ) {
      continue;
    }
    if (item.estimatedBudget > summary.comfortableBudgetCap + 80) {
      continue;
    }
    if (memberCount > item.maxGroupSize) {
      continue;
    }

    let score = 20;
    const reasons: string[] = [];
    const matchedMembers: string[] = [];

    if (input.mood && input.mood !== 'any') {
      if (input.mood === 'surprise') {
        score += item.moodTags.includes('outgoing') || item.moodTags.includes('adventurous') ? 26 : 16;
        reasons.push('Spontaneous group pick');
      } else if (item.moodTags.includes(input.mood)) {
        score += 34;
        reasons.push(`Matches "${input.mood}" group vibe`);
      } else if (moodSyns.some((s) => item.moodTags.includes(s))) {
        score += 24;
        reasons.push(`Aligns with "${input.mood}" energy`);
      }
    }

    for (const member of input.members) {
      const mLower = (member.interests || []).map((i) => i.toLowerCase());
      const interestOverlap = item.relatedInterests.some((ri) =>
        mLower.includes(ri.toLowerCase())
      );
      const catOverlap = (member.preferredCategories || []).includes(item.category);
      const withinMemberBudget = item.estimatedBudget <= (member.budgetPreference || 350) + 50;

      let memberFit = false;
      if (interestOverlap) {
        score += 14;
        memberFit = true;
      }
      if (catOverlap) {
        score += 12;
        memberFit = true;
      }
      if (withinMemberBudget) {
        score += 6;
      } else {
        score -= 10;
      }
      if (memberFit) {
        matchedMembers.push(member.name.split(' ')[0]);
      }
    }

    const ratio = Math.min(
      100,
      Math.max(35, Math.round((matchedMembers.length / memberCount) * 85 + (item.estimatedBudget <= summary.comfortableBudgetCap ? 15 : 0)))
    );

    if (matchedMembers.length > 0) {
      reasons.push(`Fits ${matchedMembers.slice(0, 3).join(', ')}`);
    }
    if (item.estimatedBudget <= summary.comfortableBudgetCap) {
      score += 12;
      reasons.push(`Inside group cap (₹${item.estimatedBudget}/person)`);
    }

    results.push({
      id: `curated:${item.id}`,
      source: 'curated',
      title: item.title,
      description: item.description,
      category: item.category,
      estimatedBudget: item.estimatedBudget,
      suggestedTimeLabel: item.suggestedTimeLabel,
      suggestedTimeSlot: item.suggestedTimeSlot,
      locationPreference: item.locationPreference,
      durationLabel: item.durationLabel ?? formatDurationLabel(item.durationMinutes ?? 60),
      isOffCampus: item.isOffCampus,
      imageUrl: item.imageUrl,
      collectiveScore: score,
      matchedMembers,
      memberMatchRatio: ratio,
      reasons: reasons.slice(0, 3),
      curatedTemplate: item,
    });
  }

  // 2. Score upcoming live campus plans that can host the group
  for (const act of liveActivities) {
    if (act.status !== 'upcoming') continue;
    if (input.timeSlot !== 'any' && act.timeSlot !== input.timeSlot) continue;
    if (act.budgetPerPerson > summary.comfortableBudgetCap + 80) continue;

    const openSeats = Math.max(0, act.maxParticipants - act.participantCount);
    if (openSeats === 0) continue;

    let score = 24;
    const reasons: string[] = ['Live campus plan'];
    const matchedMembers: string[] = [];

    if (input.mood && input.mood !== 'any' && act.moodTags.includes(input.mood)) {
      score += 32;
      reasons.push(`Matches "${input.mood}" vibe`);
    }

    for (const member of input.members) {
      const mLower = (member.interests || []).map((i) => i.toLowerCase());
      const fitsCat = (member.preferredCategories || []).includes(act.category);
      const fitsInterest = mLower.some(
        (i) => act.category.toLowerCase().includes(i) || i.includes(act.category.toLowerCase())
      );
      if (fitsCat || fitsInterest) {
        score += 13;
        matchedMembers.push(member.name.split(' ')[0]);
      }
    }

    const ratio = Math.min(
      100,
      Math.max(40, Math.round((matchedMembers.length / memberCount) * 80 + 20))
    );
    if (matchedMembers.length > 0) {
      reasons.push(`Fits ${matchedMembers.slice(0, 3).join(', ')}`);
    }

    results.push({
      id: `live:${act.id}`,
      source: 'live',
      liveActivityId: act.id,
      title: act.title,
      description: act.description,
      category: act.category,
      estimatedBudget: act.budgetPerPerson,
      suggestedTimeLabel: `${act.date} · ${act.time}`,
      suggestedTimeSlot: act.timeSlot,
      locationPreference: act.location,
      imageUrl: act.imageUrl,
      collectiveScore: score,
      matchedMembers,
      memberMatchRatio: ratio,
      reasons: reasons.slice(0, 3),
    });
  }

  results.sort((a, b) => b.collectiveScore - a.collectiveScore || a.estimatedBudget - b.estimatedBudget);

  return {
    summary,
    recommendations: results.slice(0, 6),
  };
}
