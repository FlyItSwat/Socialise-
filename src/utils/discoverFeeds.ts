import type { ActivitySummary, DiscoverGroupItem, GroupItem, MemoryItem, UserProfile } from '../types.ts';
import type { ScoredLiveActivity } from './recommendations.ts';
import { isActivityUpcoming } from './scheduleExperience.ts';

export interface DiscoverSections {
  recommended: ScoredLiveActivity[];
  aroundYou: ScoredLiveActivity[];
  friendsInterested: ScoredLiveActivity[];
  openToJoin: ScoredLiveActivity[];
  popularCampus: ScoredLiveActivity[];
  discoverGroups: DiscoverGroupItem[];
}

export function buildDiscoverSections(params: {
  rankedActivities: ScoredLiveActivity[];
  user: UserProfile;
  myGroups: GroupItem[];
  discoverGroups: DiscoverGroupItem[];
}): DiscoverSections {
  const { rankedActivities, user, myGroups, discoverGroups } = params;

  const friendUserIds = new Set<number>();
  for (const g of myGroups) {
    for (const m of g.members) {
      if (m.userId !== user.id) friendUserIds.add(m.userId);
    }
  }
  const myGroupIds = new Set(myGroups.map((g) => g.id));

  const recommended = [...rankedActivities]
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const aroundYou = [...rankedActivities]
    .filter((a) => !user.universityId || a.universityId === user.universityId || a.openToNewPeople)
    .slice(0, 6);

  const friendsInterested = rankedActivities.filter(
    (a) =>
      friendUserIds.has(a.organiserId) ||
      (a.groupId !== null && myGroupIds.has(a.groupId)) ||
      a.hasPendingInvite
  );

  const openToJoin = rankedActivities.filter((a) => a.openToNewPeople && !a.isParticipant);

  const popularCampus = [...rankedActivities].sort((a, b) => {
    const aSameUni = a.universityId === user.universityId ? 1 : 0;
    const bSameUni = b.universityId === user.universityId ? 1 : 0;
    if (bSameUni !== aSameUni) return bSameUni - aSameUni;
    return b.participantCount - a.participantCount;
  });

  const sortedDiscoverGroups = [...discoverGroups].sort((a, b) => {
    const aSameUni = a.universityId === user.universityId ? 1 : 0;
    const bSameUni = b.universityId === user.universityId ? 1 : 0;
    if (bSameUni !== aSameUni) return bSameUni - aSameUni;
    return b.memberCount - a.memberCount;
  });

  return {
    recommended,
    aroundYou,
    friendsInterested,
    openToJoin,
    popularCampus,
    discoverGroups: sortedDiscoverGroups,
  };
}

export function countUnreadGroupMessages(
  messages: Array<{ userId: number; createdAt: string | Date }>,
  currentUserId: number,
  lastReadAt: string | Date | null | undefined
): number {
  const readTime = lastReadAt ? new Date(lastReadAt).getTime() : 0;
  return messages.filter((msg) => {
    if (msg.userId === currentUserId) return false;
    const msgTime = new Date(msg.createdAt).getTime();
    return msgTime > readTime;
  }).length;
}

export function formatMemoryMonthLabel(dateStr: string): string {
  const parsed = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) {
    return 'Earlier';
  }
  return parsed.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function groupMemoriesByMonth(
  items: MemoryItem[]
): Array<{ monthKey: string; label: string; memories: MemoryItem[] }> {
  const buckets = new Map<string, { label: string; memories: MemoryItem[] }>();
  const sorted = [...items].sort((a, b) => b.activityDate.localeCompare(a.activityDate));
  for (const mem of sorted) {
    const monthKey = mem.activityDate.slice(0, 7) || 'earlier';
    const existing = buckets.get(monthKey);
    if (existing) {
      existing.memories.push(mem);
    } else {
      buckets.set(monthKey, {
        label: formatMemoryMonthLabel(mem.activityDate),
        memories: [mem],
      });
    }
  }
  return Array.from(buckets.entries()).map(([monthKey, val]) => ({
    monthKey,
    label: val.label,
    memories: val.memories,
  }));
}

export function filterActivitiesForGroupTab(
  activities: ActivitySummary[] | GroupItem['activities'],
  tab: 'upcoming' | 'completed' | 'cancelled'
) {
  if (tab === 'upcoming') {
    return activities.filter((a) => isActivityUpcoming(a));
  }
  return activities.filter((a) => a.status === tab);
}
