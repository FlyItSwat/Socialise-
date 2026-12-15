import type {
  ActivitySummary,
  BehaviouralNudgeItem,
  ConnectionCandidate,
  DecideSessionItem,
  GroupItem,
  SocialIntelligenceProfile,
} from '../types.ts';
import { isActivityUpcoming } from './scheduleExperience.ts';

export function isWithinQuietHours(hour: number, startHour: number, endHour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  const s = ((startHour % 24) + 24) % 24;
  const e = ((endHour % 24) + 24) % 24;
  if (s === e) return false;
  if (s < e) {
    return h >= s && h < e;
  }
  // Wraps midnight (e.g. 23 -> 7)
  return h >= s || h < e;
}

export function buildBehaviouralNudges(params: {
  profile: SocialIntelligenceProfile;
  groups: GroupItem[];
  connections: ConnectionCandidate[];
  activities: ActivitySummary[];
  activeDecideSessions: DecideSessionItem[];
  now?: Date;
}): BehaviouralNudgeItem[] {
  const {
    profile,
    groups,
    connections,
    activities,
    activeDecideSessions,
    now = new Date(),
  } = params;

  if (profile.nudgeFrequency === 'off') return [];
  if (isWithinQuietHours(now.getHours(), profile.quietHoursStart, profile.quietHoursEnd)) {
    return [];
  }

  const dismissed = new Set(profile.dismissedNudgeKeys ?? []);
  const nudges: BehaviouralNudgeItem[] = [];

  // 1. Decision Paralysis Nudge (only if there is an active unlocked decide session)
  const openDecide = activeDecideSessions.find((s) => s.status === 'voting' || s.status === 'collecting');
  if (openDecide) {
    const key = `decision_paralysis_${openDecide.id}`;
    if (!dismissed.has(key)) {
      nudges.push({
        key,
        kind: 'decision_paralysis',
        title: `Still deciding for ${openDecide.groupName || 'your crew'}?`,
        body: 'Skip the back-and-forth — roll a quick tie-breaker or lock the top option in 1 tap.',
        ctaLabel: 'Settle in 1 tap',
        ctaMode: 'with_people',
        ctaPrompt: 'Pick the single easiest option right now for our vote.',
        targetGroupId: openDecide.groupId,
      });
    }
  }

  // 2. Inactive Squad Chai Reconnect (strictly grounded in real group activity timestamps)
  const sevenDaysMs = 7 * 24 * 60 * 60 * 1000;
  for (const grp of groups) {
    if (grp.members.filter((m) => m.status === 'active').length < 2) continue;
    const latestPlanTs = grp.activities.reduce((maxTs, act) => {
      const parsed = Date.parse(act.date);
      return Number.isFinite(parsed) && parsed > maxTs ? parsed : maxTs;
    }, 0);
    if (latestPlanTs === 0 || now.getTime() - latestPlanTs > sevenDaysMs) {
      const key = `inactive_squad_${grp.id}`;
      if (!dismissed.has(key)) {
        nudges.push({
          key,
          kind: 'inactive_squad',
          title: `${grp.name} hasn't hung out recently`,
          body: 'Send a zero-prep 30-min chai or RH lounge game invite to bring everyone back together.',
          ctaLabel: `Plan with ${grp.name.split(' ')[0]}`,
          ctaMode: 'with_people',
          ctaPrompt: `Quick 30-minute chai or hangout for ${grp.name} right now.`,
          targetGroupId: grp.id,
        });
        break;
      }
    }
  }

  // 3. Shared-Interest Friend Connector (only grounded in real sharedInterests)
  const sharedConn = connections.find(
    (c) => c.connectionStatus === 'connected' && c.sharedInterests && c.sharedInterests.length > 0
  );
  if (sharedConn) {
    const topShared = sharedConn.sharedInterests[0];
    const key = `shared_interest_${sharedConn.id}_${topShared.toLowerCase().replace(/\s+/g, '_')}`;
    if (!dismissed.has(key)) {
      nudges.push({
        key,
        kind: 'shared_interest',
        title: `You & ${sharedConn.name.split(' ')[0]} both enjoy ${topShared}`,
        body: `Grab a quick ${topShared.toLowerCase()} session or catch up this week.`,
        ctaLabel: `Plan with ${sharedConn.name.split(' ')[0]}`,
        ctaMode: 'with_people',
        ctaPrompt: `Suggest 3 ${topShared} ideas for me and ${sharedConn.name.split(' ')[0]}.`,
        targetFriendId: sharedConn.id,
      });
    }
  }

  // 4. Gentle Solo / Newcomer Welcome (if 0 upcoming plans)
  const myUpcoming = activities.filter((a) => a.isParticipant && isActivityUpcoming(a));
  if (myUpcoming.length === 0) {
    const key = `gentle_solo_${now.toISOString().slice(0, 10)}`;
    if (!dismissed.has(key)) {
      nudges.push({
        key,
        kind: 'newcomer_welcome',
        title: 'Low-pressure ways to get out today',
        body: 'No big commitment needed — try a short solo chai walk or join a beginner-friendly table.',
        ctaLabel: 'See low-pressure picks',
        ctaMode: 'just_me',
        ctaPrompt: 'Give me 3 low-pressure, easy solo or open-group options right now.',
      });
    }
  }

  // 5. Novelty Nudge (if last 2 participated activities share the same category)
  const myHistory = activities.filter((a) => a.isParticipant).slice(0, 2);
  if (myHistory.length === 2 && myHistory[0].category === myHistory[1].category) {
    const repeatedCat = myHistory[0].category;
    const key = `novelty_${repeatedCat.toLowerCase().replace(/\s+/g, '_')}`;
    if (!dismissed.has(key)) {
      nudges.push({
        key,
        kind: 'novelty',
        title: `Up for switching things up from ${repeatedCat}?`,
        body: 'You have done similar hangouts back-to-back. Here are 3 fresh vibes to keep it exciting.',
        ctaLabel: 'Try something new',
        ctaMode: 'just_me',
        ctaPrompt: `Suggest 3 fresh ideas that are NOT ${repeatedCat}.`,
      });
    }
  }

  const limit = profile.nudgeFrequency === 'light' ? 1 : 2;
  return nudges.slice(0, limit);
}
