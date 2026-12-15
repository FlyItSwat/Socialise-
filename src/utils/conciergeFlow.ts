import type { DecideSessionOptionSnapshot } from '../db/schema.ts';
import type {
  ActivitySummary,
  ConnectionCandidate,
  GroupItem,
  StudentSummary,
  UserProfile,
} from '../types.ts';
import { getAutoTimeSlot, type ResolvedTimeSlot, type TravelScope } from './decideEngine.ts';
import { rankSpontaneousOptions } from './spontaneousEngine.ts';

export type ConciergeHangoutMode = 'solo' | 'group' | 'friend';

export interface ConciergeCardOption {
  id: string;
  title: string;
  description: string;
  category: string;
  location: string;
  estimatedBudget: number;
  durationMinutes: number;
  suggestedTimeSlot: ResolvedTimeSlot;
  isOffCampus: boolean;
  moodTags: string[];
  whyItFits: string;
  starterTip: string;
  bestWindow?: string;
}

export interface ConciergeFilters {
  budgetMax: number | null;
  travelScope: TravelScope;
  timeSlot: ResolvedTimeSlot | 'auto';
  energy: 'any' | 'low' | 'medium' | 'high';
  isDate: boolean;
}

export interface TargetCompatibilitySummary {
  displayTitle: string;
  subtitle: string;
  sharedInterests: string[];
  savedNotesSummary: string;
  compatibilityPitch: string;
  memberCount: number;
}

export type PersonalityNotesMap = Record<string, string>; // key: `friend:${id}` or `group:${id}`

export function getFriendNoteKey(friendId: number): string {
  return `friend:${friendId}`;
}

export function getGroupNoteKey(groupId: number): string {
  return `group:${groupId}`;
}

export function buildTargetCompatibility(params: {
  mode: ConciergeHangoutMode;
  me: Pick<UserProfile, 'name' | 'interests' | 'budgetPreference' | 'bio'>;
  group: GroupItem | null;
  selectedFriends: Array<Pick<StudentSummary, 'id' | 'name' | 'batch' | 'bio' | 'interests'>>;
  connections?: Array<Pick<ConnectionCandidate, 'id' | 'todayMood' | 'todayMoodNote' | 'sharedInterests'>>;
  personalityNotes?: PersonalityNotesMap;
}): TargetCompatibilitySummary {
  const { mode, me, group, selectedFriends, connections = [], personalityNotes = {} } = params;
  const myInterests = new Set((me.interests ?? []).map((s) => s.toLowerCase()));

  if (mode === 'group' && group) {
    const activeMembers = group.members.filter((m) => m.status === 'active');
    const allMemberInterests = new Map<string, number>();
    for (const m of activeMembers) {
      for (const intr of m.interests ?? []) {
        allMemberInterests.set(intr, (allMemberInterests.get(intr) ?? 0) + 1);
      }
    }
    const rankedShared = Array.from(allMemberInterests.entries())
      .sort((a, b) => b[1] - a[1])
      .map(([intr]) => intr);
    const sharedInterests =
      group.sharedInterests.length > 0 ? group.sharedInterests.slice(0, 4) : rankedShared.slice(0, 4);
    const savedNote = (personalityNotes[getGroupNoteKey(group.id)] || '').trim();
    const moodPart = group.defaultMood ? `${group.defaultMood} mood` : 'Social mood';
    const notePart = savedNote ? ` · Note: "${savedNote}"` : '';

    return {
      displayTitle: group.name,
      subtitle: `${activeMembers.length || 1} members · ${moodPart}`,
      sharedInterests,
      savedNotesSummary: savedNote,
      compatibilityPitch:
        sharedInterests.length > 0
          ? `${group.name} loves ${sharedInterests.slice(0, 3).join(', ')}${notePart}`
          : `${activeMembers.length} friends ready to sync${notePart}`,
      memberCount: Math.max(2, activeMembers.length || 2),
    };
  }

  if (mode === 'friend' && selectedFriends.length > 0) {
    const connById = new Map(connections.map((c) => [c.id, c]));
    const first = selectedFriends[0];
    const extraCount = selectedFriends.length - 1;
    const shared = Array.from(
      new Set(
        selectedFriends.flatMap((f) =>
          (f.interests ?? []).filter((intr) => myInterests.has(intr.toLowerCase()))
        )
      )
    );
    const noteLines = selectedFriends
      .map((f) => {
        const note = (personalityNotes[getFriendNoteKey(f.id)] || '').trim();
        return note ? `${f.name.split(' ')[0]}: ${note}` : '';
      })
      .filter(Boolean);

    const firstConn = connById.get(first.id);
    const moodText = firstConn?.todayMood ? ` · Feeling ${firstConn.todayMood}` : '';
    const displayTitle =
      extraCount > 0
        ? `${first.name.split(' ')[0]} + ${extraCount} friend${extraCount > 1 ? 's' : ''}`
        : first.name;

    const pitchParts: string[] = [];
    if (shared.length > 0) {
      pitchParts.push(`You share ${shared.slice(0, 3).join(', ')}`);
    } else if (first.interests?.length) {
      pitchParts.push(`${first.name.split(' ')[0]} likes ${first.interests.slice(0, 2).join(' & ')}`);
    }
    if (firstConn?.todayMood) {
      pitchParts.push(`today's vibe is ${firstConn.todayMood}`);
    }
    if (noteLines.length > 0) {
      pitchParts.push(`saved vibe: "${noteLines[0]}"`);
    }

    return {
      displayTitle,
      subtitle:
        extraCount > 0
          ? `${1 + selectedFriends.length} people private crew`
          : `${first.batch}${moodText}`,
      sharedInterests: shared.slice(0, 4),
      savedNotesSummary: noteLines.join(' | '),
      compatibilityPitch:
        pitchParts.length > 0
          ? pitchParts.join(' · ')
          : `Tailored private plan just for you & ${displayTitle}`,
      memberCount: 1 + selectedFriends.length,
    };
  }

  return {
    displayTitle: 'Solo / Open Plan',
    subtitle: 'Open to people nearby',
    sharedInterests: (me.interests ?? []).slice(0, 3),
    savedNotesSummary: '',
    compatibilityPitch: `Matched to ${me.name.split(' ')[0]}'s interests & timing right now`,
    memberCount: 6,
  };
}

export function buildScopedPlanPayload(params: {
  card: ConciergeCardOption;
  mode: ConciergeHangoutMode;
  group: GroupItem | null;
  selectedFriendIds: number[];
  startNow?: boolean;
}): {
  title: string;
  description: string;
  category: string;
  moodTags: string[];
  date: string;
  time: string;
  location: string;
  budgetPerPerson: number;
  maxParticipants: number;
  visibility: 'friends_only' | 'open_everyone';
  joinPolicy: 'direct';
  openToNewPeople: boolean;
  isOffCampus: boolean;
  status: 'ongoing' | 'upcoming';
  groupId: number | null;
  inviteeIds: number[];
  extraFriendIds: number[];
  suggestionKey: string;
} {
  const { card, mode, group, selectedFriendIds, startNow = true } = params;
  const now = new Date();
  const dateStr = now.toISOString().slice(0, 10);
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const timeStr = startNow ? `${hh}:${mm}` : '20:30';
  const status: 'ongoing' | 'upcoming' = startNow ? 'ongoing' : 'upcoming';

  if (mode === 'group' && group) {
    const activeMembersCount = Math.max(
      2,
      group.members.filter((m) => m.status === 'active').length || 4
    );
    return {
      title: card.title.slice(0, 100),
      description: card.description.slice(0, 500),
      category: card.category || 'Hangout',
      moodTags: card.moodTags?.length ? card.moodTags.slice(0, 5) : ['social'],
      date: dateStr,
      time: timeStr,
      location: card.location || 'Current Area',
      budgetPerPerson: Math.max(0, Math.round(card.estimatedBudget || 0)),
      maxParticipants: activeMembersCount,
      visibility: 'friends_only',
      joinPolicy: 'direct',
      openToNewPeople: false,
      isOffCampus: Boolean(card.isOffCampus),
      status,
      groupId: group.id,
      inviteeIds: [],
      extraFriendIds: [],
      suggestionKey: card.id,
    };
  }

  if (mode === 'friend' && selectedFriendIds.length > 0) {
    const uniqueFriendIds = Array.from(new Set(selectedFriendIds.filter((id) => id > 0)));
    return {
      title: card.title.slice(0, 100),
      description: card.description.slice(0, 500),
      category: card.category || 'Hangout',
      moodTags: card.moodTags?.length ? card.moodTags.slice(0, 5) : ['social'],
      date: dateStr,
      time: timeStr,
      location: card.location || 'Current Area',
      budgetPerPerson: Math.max(0, Math.round(card.estimatedBudget || 0)),
      maxParticipants: Math.max(2, 1 + uniqueFriendIds.length),
      visibility: 'friends_only',
      joinPolicy: 'direct',
      openToNewPeople: false,
      isOffCampus: Boolean(card.isOffCampus),
      status,
      groupId: null,
      inviteeIds: uniqueFriendIds,
      extraFriendIds: startNow ? uniqueFriendIds : [],
      suggestionKey: card.id,
    };
  }

  return {
    title: card.title.slice(0, 100),
    description: card.description.slice(0, 500),
    category: card.category || 'Hangout',
    moodTags: card.moodTags?.length ? card.moodTags.slice(0, 5) : ['social'],
    date: dateStr,
    time: timeStr,
    location: card.location || 'Current Area',
    budgetPerPerson: Math.max(0, Math.round(card.estimatedBudget || 0)),
    maxParticipants: 6,
    visibility: 'open_everyone',
    joinPolicy: 'direct',
    openToNewPeople: true,
    isOffCampus: Boolean(card.isOffCampus),
    status,
    groupId: null,
    inviteeIds: [],
    extraFriendIds: [],
    suggestionKey: card.id,
  };
}

export interface AdaptiveModelSelection {
  model: 'gemini-3.5-flash-lite' | 'gemini-4-hydrogen';
  thinkingLevel: 'MINIMAL' | 'LOW';
  tier: 'flash-lite' | 'adaptive-hydrogen';
}

export interface ConciergeMemberTrait {
  name: string;
  likes: string[];
  vibeNote?: string;
}

export function selectAdaptiveConciergeModel(params: {
  prompt: string;
  mode: ConciergeHangoutMode;
  memberCount: number;
  filters?: Partial<ConciergeFilters>;
  hasPersonalityNotes?: boolean;
}): AdaptiveModelSelection {
  const { prompt, mode, memberCount, filters, hasPersonalityNotes } = params;
  const trimmed = (prompt || '').trim().toLowerCase();
  const isComplexReasoning =
    Boolean(filters?.isDate) ||
    trimmed.length > 130 ||
    /\b(itinerary|compare|compromise|schedule|between everyone|compatibility|all of us)\b/i.test(
      trimmed
    ) ||
    (mode === 'group' && memberCount >= 7 && Boolean(hasPersonalityNotes));

  if (isComplexReasoning) {
    return {
      model: 'gemini-4-hydrogen',
      thinkingLevel: 'LOW',
      tier: 'adaptive-hydrogen',
    };
  }

  return {
    model: 'gemini-3.5-flash-lite',
    thinkingLevel: 'MINIMAL',
    tier: 'flash-lite',
  };
}

export function buildMemberReasoningSummary(
  meName: string,
  meLikes: string[],
  memberTraits: ConciergeMemberTrait[]
): string {
  const parts: string[] = [];
  for (const m of memberTraits.slice(0, 3)) {
    const first = m.name.split(' ')[0];
    const likeText = m.likes.slice(0, 2).join(' & ');
    if (likeText && m.vibeNote) {
      parts.push(`${first} likes ${likeText} (${m.vibeNote})`);
    } else if (likeText) {
      parts.push(`${first} is into ${likeText}`);
    } else if (m.vibeNote) {
      parts.push(`${first} has a ${m.vibeNote} vibe`);
    }
  }
  if (parts.length === 0 && meLikes.length > 0) {
    return `You like ${meLikes.slice(0, 2).join(' & ')}`;
  }
  if (meLikes.length > 0 && parts.length > 0) {
    return `${parts.join(', ')} and you enjoy ${meLikes[0]}`;
  }
  return parts.join(', ');
}

export function filterVisibleExternalVotes<
  T extends {
    id: number;
    status: string;
    groupId: number | null;
    lockedActivityId: number | null;
  },
>(params: {
  sessions: T[];
  embeddedSessionIds: Set<number>;
  dismissedSessionIds: Set<number>;
  hasCompletedPlanInChat: boolean;
  activePlanGroupIds: Set<number>;
}): T[] {
  const {
    sessions,
    embeddedSessionIds,
    dismissedSessionIds,
    hasCompletedPlanInChat,
    activePlanGroupIds,
  } = params;

  if (hasCompletedPlanInChat) return [];

  return sessions
    .filter((s) => {
      if (s.status === 'locked' || s.status === 'cancelled') return false;
      if (s.lockedActivityId) return false;
      if (embeddedSessionIds.has(s.id) || dismissedSessionIds.has(s.id)) return false;
      if (s.groupId && activePlanGroupIds.has(s.groupId)) return false;
      return true;
    })
    .slice(0, 2);
}

export function buildDecideShortlistFromCards(
  cards: ConciergeCardOption[]
): DecideSessionOptionSnapshot[] {
  return cards.slice(0, 6).map((c) => ({
    key: c.id,
    title: c.title,
    category: c.category,
    location: c.location,
    estimatedBudget: Math.max(0, Math.round(c.estimatedBudget || 0)),
    durationMinutes: c.durationMinutes || 60,
    isOffCampus: Boolean(c.isOffCampus),
    reasons: [c.whyItFits].filter(Boolean),
    practicalNotes: c.starterTip,
  }));
}

export function formatConciergeBestWindow(
  slot: ResolvedTimeSlot,
  durationMinutes: number,
  isOffCampus: boolean
): string {
  const dur = durationMinutes >= 60 ? `${Math.round((durationMinutes / 60) * 10) / 10} hr` : `${durationMinutes} min`;
  if (slot === 'night') return `Open late tonight · ${dur}`;
  if (slot === 'evening') return isOffCampus ? `Evening run · ${dur}` : `Best right now · ${dur}`;
  if (slot === 'afternoon') return isOffCampus ? `Afternoon trip · ${dur}` : `Ideal this break · ${dur}`;
  return `Fresh morning pick · ${dur}`;
}

export function buildPersonalizedFallbackCards(params: {
  prompt: string;
  me: Pick<UserProfile, 'name' | 'interests' | 'preferredCategories' | 'budgetPreference'>;
  targetName: string;
  sharedInterests: string[];
  personalityNotesText: string;
  memberTraits?: ConciergeMemberTrait[];
  groupSize: number;
  filters?: Partial<ConciergeFilters>;
  hour?: number;
  excludeTitles?: string[];
}): {
  answer: string;
  clarifyingQuestion: string;
  quickReplies: string[];
  cards: ConciergeCardOption[];
} {
  const {
    prompt,
    me,
    targetName,
    sharedInterests,
    personalityNotesText,
    memberTraits = [],
    groupSize,
    filters,
    hour,
    excludeTitles = [],
  } = params;
  const enrichedPrompt = [
    prompt,
    sharedInterests.join(' '),
    personalityNotesText,
    memberTraits.flatMap((m) => [m.likes.join(' '), m.vibeNote || '']).join(' '),
    filters?.isDate ? 'cozy coffee date two of us' : '',
    filters?.travelScope === 'campus_only' ? 'walkable nearby' : '',
    filters?.travelScope === 'sonipat_nearby' ? 'short ride food' : '',
  ]
    .filter(Boolean)
    .join(' ');

  const ranked = rankSpontaneousOptions({
    user: me,
    prompt: enrichedPrompt,
    groupSizeOverride: groupSize,
    budgetCapOverride: filters?.budgetMax ?? undefined,
    hour,
  });

  const slot: ResolvedTimeSlot =
    filters?.timeSlot && filters.timeSlot !== 'auto'
      ? filters.timeSlot
      : getAutoTimeSlot(hour !== undefined ? new Date(new Date().setHours(hour)) : new Date());

  const excludeNorm = new Set(
    excludeTitles.map((t) => t.trim().toLowerCase()).filter(Boolean)
  );
  const fullPool = ranked.candidatesForAi.length > 0
    ? ranked.candidatesForAi
    : [ranked.topPick, ...ranked.alternatives];
  const freshPool = fullPool.filter(
    (item) => !excludeNorm.has(item.title.trim().toLowerCase())
  );
  const picks = (freshPool.length >= 3
    ? freshPool
    : [...freshPool, ...fullPool.filter((i) => !freshPool.some((f) => f.id === i.id))]
  ).slice(0, 3);

  const reasonSummary = buildMemberReasoningSummary(me.name, me.interests ?? [], memberTraits);
  const cards: ConciergeCardOption[] = picks.map((p, idx) => {
    const traitForIdx = memberTraits[idx % Math.max(1, memberTraits.length)];
    const traitPerson = traitForIdx?.name?.split(' ')[0];
    const traitLike = traitForIdx?.likes?.[0] || sharedInterests[0];
    const customReason =
      traitPerson && traitLike
        ? `${traitPerson} likes ${traitLike}${traitForIdx?.vibeNote ? ` (${traitForIdx.vibeNote})` : ''} — great match with ${p.category.toLowerCase()}.`
        : reasonSummary
        ? `${reasonSummary} — matches this spot right now.`
        : p.whyItFits;
    const durationMinutes = p.durationMinutes || 60;

    return {
      id: p.id || `card-${idx}-${Date.now()}`,
      title: p.title,
      description: p.description,
      category: p.category,
      location: p.location,
      estimatedBudget: p.estimatedBudget,
      durationMinutes,
      suggestedTimeSlot: slot,
      isOffCampus: p.isOffCampus,
      moodTags: p.moodTags?.length ? p.moodTags : ['spontaneous'],
      whyItFits: customReason,
      starterTip: p.spotTip || p.makeItFunTips?.[0] || 'Keep it spontaneous and show up together!',
      bestWindow: formatConciergeBestWindow(slot, durationMinutes, Boolean(p.isOffCampus)),
    };
  });

  const isPrivateTarget = targetName !== 'Solo / Open Plan' && targetName !== 'Solo / Open Campus';
  const answer = isPrivateTarget
    ? reasonSummary
      ? `Since ${reasonSummary}, I'm suggesting these 3 spots for ${targetName}. Pick one to lock privately or start a live vote!`
      : `Put together 3 picks tailored for you & ${targetName}${
          sharedInterests.length ? ` (leaning into ${sharedInterests.slice(0, 2).join(' & ')})` : ''
        }. Lock one privately or let everyone vote!`
    : reasonSummary
    ? `${reasonSummary} — here are 3 super quick ideas ready right now!`
    : `Here are 3 spontaneous ideas matching your ${ranked.parsedIntent.mood} vibe right now. Pick one to go live or roll the dice!`;

  return {
    answer,
    clarifyingQuestion: 'Want to narrow or remix these?',
    quickReplies: [
      'Keep it under ₹150',
      'Only walkable nearby',
      'Something more active',
      'Quick under 45 mins',
    ],
    cards,
  };
}

export function isPlanVisibleToScopeLabel(act: Pick<ActivitySummary, 'visibility' | 'groupName' | 'maxParticipants'>): string {
  if (act.visibility === 'friends_only') {
    if (act.groupName) return `Private to ${act.groupName}`;
    return act.maxParticipants <= 2 ? 'Private 1-on-1' : 'Private invite-only';
  }
  return 'Open Nearby';
}
