import type { ActivitySummary, BirthdayItem, NotificationItem } from '../types.ts';
import { isActivityUpcoming } from './scheduleExperience.ts';

export function getBirthdayCountdown(
  birthDate: string,
  referenceDate: Date = new Date()
): { daysUntil: number; ageTurning: number | null; label: string; isToday: boolean } {
  const parts = birthDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return { daysUntil: 365, ageTurning: null, label: 'Upcoming', isToday: false };
  }
  const [birthYear, month, day] = parts;
  const todayMidnight = new Date(
    referenceDate.getFullYear(),
    referenceDate.getMonth(),
    referenceDate.getDate()
  );

  let next = new Date(referenceDate.getFullYear(), month - 1, day);
  if (next.getTime() < todayMidnight.getTime()) {
    next = new Date(referenceDate.getFullYear() + 1, month - 1, day);
  }
  const daysUntil = Math.round((next.getTime() - todayMidnight.getTime()) / 86400000);
  const ageTurning = birthYear > 1920 ? next.getFullYear() - birthYear : null;

  let label = `In ${daysUntil} days`;
  if (daysUntil === 0) label = 'Today! 🎂';
  else if (daysUntil === 1) label = 'Tomorrow 🎉';
  else if (daysUntil <= 7) label = `In ${daysUntil} days`;

  return {
    daysUntil,
    ageTurning,
    label,
    isToday: daysUntil === 0,
  };
}

export function sortBirthdaysByUpcoming(
  birthdays: BirthdayItem[],
  referenceDate: Date = new Date()
): Array<BirthdayItem & { daysUntil: number; label: string; isToday: boolean; ageTurning: number | null }> {
  return birthdays
    .map((b) => {
      const cd = getBirthdayCountdown(b.birthDate, referenceDate);
      return {
        ...b,
        ...cd,
      };
    })
    .sort((a, b) => a.daysUntil - b.daysUntil || a.personName.localeCompare(b.personName));
}

export interface AccurateNotificationBuildResult {
  newNotifications: NotificationItem[];
  nextDeliveredKeys: Set<string>;
}

export function buildAccurateNotifications(params: {
  activities: ActivitySummary[];
  birthdays: BirthdayItem[];
  dmUnreadCount: number;
  currentUserId: number;
  deliveredKeys: Set<string>;
  referenceDate?: Date;
}): AccurateNotificationBuildResult {
  const {
    activities,
    birthdays,
    dmUnreadCount,
    currentUserId,
    deliveredKeys,
    referenceDate = new Date(),
  } = params;

  const nextKeys = new Set(deliveredKeys);
  const newNotifications: NotificationItem[] = [];
  const todayIso = `${referenceDate.getFullYear()}-${String(referenceDate.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(referenceDate.getDate()).padStart(2, '0')}`;
  const tomorrowDate = new Date(referenceDate.getTime() + 86400000);
  const tomorrowIso = `${tomorrowDate.getFullYear()}-${String(
    tomorrowDate.getMonth() + 1
  ).padStart(2, '0')}-${String(tomorrowDate.getDate()).padStart(2, '0')}`;

  let idCounter = Math.floor(referenceDate.getTime());

  // 1. Real Birthdays Today & Coming Up Within 3 Days
  const sortedBirthdays = sortBirthdaysByUpcoming(birthdays, referenceDate);
  for (const b of sortedBirthdays) {
    if (b.daysUntil === 0) {
      const key = `bday-today-${b.id}-${todayIso}`;
      if (!nextKeys.has(key)) {
        nextKeys.add(key);
        newNotifications.push({
          id: ++idCounter,
          type: 'birthday_today',
          title: `🎂 Happy Birthday ${b.personName}!`,
          body: `${b.personName}'s birthday is today (${b.relation}). Tap to launch a birthday surprise plan!`,
          linkType: 'birthdays',
          linkId: null,
          isRead: false,
          createdAt: referenceDate.toISOString(),
        });
      }
    } else if (b.daysUntil <= 3) {
      const key = `bday-soon-${b.id}-${todayIso}`;
      if (!nextKeys.has(key)) {
        nextKeys.add(key);
        newNotifications.push({
          id: ++idCounter,
          type: 'birthday_upcoming',
          title: `🎈 ${b.personName}'s Birthday ${b.label}`,
          body: b.giftNote
            ? `Idea saved: ${b.giftNote}. Tap to schedule their birthday plan.`
            : `Coming up ${b.label.toLowerCase()} — set up a birthday celebration plan!`,
          linkType: 'birthdays',
          linkId: null,
          isRead: false,
          createdAt: referenceDate.toISOString(),
        });
      }
    }
  }

  // 2. Live Ongoing Activities
  for (const act of activities) {
    if (act.status === 'ongoing' && (act.isParticipant || act.organiserId === currentUserId)) {
      const key = `ongoing-act-${act.id}`;
      if (!nextKeys.has(key)) {
        nextKeys.add(key);
        newNotifications.push({
          id: ++idCounter,
          type: 'activity_live',
          title: `Live now: ${act.title}`,
          body: `Happening at ${act.location} (${act.participantCount} going). Tap for directions & step-by-step guide.`,
          linkType: 'activity',
          linkId: act.id,
          isRead: false,
          createdAt: referenceDate.toISOString(),
        });
      }
    }
  }

  // 3. Upcoming Plans Happening Today or Tomorrow
  for (const act of activities) {
    if (
      isActivityUpcoming(act, todayIso) &&
      (act.isParticipant || act.organiserId === currentUserId) &&
      (act.date === todayIso || act.date === tomorrowIso)
    ) {
      const whenWord = act.date === todayIso ? 'today' : 'tomorrow';
      const key = `upcoming-act-${act.id}-${act.date}`;
      if (!nextKeys.has(key)) {
        nextKeys.add(key);
        newNotifications.push({
          id: ++idCounter,
          type: 'activity_upcoming',
          title: `Upcoming ${whenWord}: ${act.title}`,
          body: `${act.time} at ${act.location} · Tap to view meetup spot & steps.`,
          linkType: 'activity',
          linkId: act.id,
          isRead: false,
          createdAt: referenceDate.toISOString(),
        });
      }
    }
  }

  // 4. Pending Invitations
  for (const act of activities) {
    if (act.hasPendingInvite) {
      const key = `pending-invite-${act.id}`;
      if (!nextKeys.has(key)) {
        nextKeys.add(key);
        newNotifications.push({
          id: ++idCounter,
          type: 'activity_invite',
          title: `Invite from ${act.organiserName}: ${act.title}`,
          body: `${act.date} at ${act.time} · ${act.location}. Tap to accept or decline.`,
          linkType: 'activity',
          linkId: act.id,
          isRead: false,
          createdAt: referenceDate.toISOString(),
        });
      }
    }
  }

  // 5. Real Unread Direct Messages Count
  if (dmUnreadCount > 0) {
    const key = `dm-unread-${dmUnreadCount}-${todayIso}`;
    if (!nextKeys.has(key)) {
      nextKeys.add(key);
      newNotifications.push({
        id: ++idCounter,
        type: 'dm_summary',
        title: `${dmUnreadCount} unread campus ${dmUnreadCount === 1 ? 'message' : 'messages'}`,
        body: 'Tap to open your direct & squad chats inbox.',
        linkType: 'dm',
        linkId: null,
        isRead: false,
        createdAt: referenceDate.toISOString(),
      });
    }
  }

  return {
    newNotifications,
    nextDeliveredKeys: nextKeys,
  };
}

export function getNotificationFingerprint(n: Pick<NotificationItem, 'type' | 'linkType' | 'linkId' | 'title' | 'body'>): string {
  const norm = (v: unknown) =>
    String(v ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, ' ');
  return `${norm(n.type)}|${norm(n.linkType)}|${norm(n.linkId)}|${norm(n.title)}|${norm(n.body).slice(0, 80)}`;
}

export function dedupeNotifications(list: NotificationItem[]): NotificationItem[] {
  const seenIds = new Set<number>();
  const seenFingerprints = new Set<string>();
  const out: NotificationItem[] = [];

  for (const item of list) {
    if (seenIds.has(item.id)) continue;
    const fp = getNotificationFingerprint(item);
    if (seenFingerprints.has(fp)) continue;
    seenIds.add(item.id);
    seenFingerprints.add(fp);
    out.push(item);
  }

  return out;
}
