import test from 'node:test';
import assert from 'node:assert/strict';
import type { ActivitySummary } from '../types.ts';
import {
  buildCalendarMonthGrid,
  getUpcomingChronologicalPlans,
  groupActivitiesByDate,
} from './calendarPlans.ts';

function mockActivity(overrides: Partial<ActivitySummary>): ActivitySummary {
  return {
    id: 1,
    title: 'Sample Plan',
    description: 'Sample description',
    category: 'Food',
    moodTags: [],
    date: '2026-12-16',
    time: '18:00',
    timeSlot: 'evening',
    location: 'Corner Cafe',
    universityId: 1,
    universityName: 'Ashoka',
    budgetPerPerson: 150,
    maxParticipants: 6,
    participantCount: 2,
    visibility: 'open_everyone',
    joinPolicy: 'direct',
    openToNewPeople: true,
    status: 'upcoming',
    activityType: 'hangout',
    imageUrl: null,
    organiserId: 1,
    organiserName: 'Ananya',
    organiserUsername: 'ananya',
    organiserAvatar: null,
    groupId: null,
    isParticipant: true,
    hasPendingRequest: false,
    hasPendingInvite: false,
    ...overrides,
  };
}

test('buildCalendarMonthGrid produces valid 35 or 42 cell month grid and attaches upcoming plans by date', () => {
  const acts = [
    mockActivity({ id: 10, date: '2026-12-15', time: '20:00', title: 'Night Tea' }),
    mockActivity({ id: 11, date: '2026-12-15', time: '14:00', title: 'Afternoon Coffee' }),
    mockActivity({ id: 12, date: '2026-12-20', status: 'completed', title: 'Done' }),
  ];

  const cells = buildCalendarMonthGrid(2026, 11, acts, '2026-12-14');
  assert.ok(cells.length === 35 || cells.length === 42);
  const dec14 = cells.find((c) => c.dateStr === '2026-12-14');
  const dec15 = cells.find((c) => c.dateStr === '2026-12-15');
  const dec20 = cells.find((c) => c.dateStr === '2026-12-20');

  assert.ok(dec14?.isToday);
  assert.equal(dec15?.plans.length, 2);
  assert.equal(dec15?.plans[0].title, 'Afternoon Coffee');
  assert.equal(dec15?.plans[1].title, 'Night Tea');
  assert.equal(dec20?.plans.length, 0);
});

test('groupActivitiesByDate excludes cancelled and completed items and sorts by time', () => {
  const grouped = groupActivitiesByDate([
    mockActivity({ id: 1, date: '2026-12-18', time: '21:00', title: 'Late Snack' }),
    mockActivity({ id: 2, date: '2026-12-18', time: '16:00', title: 'Early Chai' }),
    mockActivity({ id: 3, date: '2026-12-18', status: 'cancelled', title: 'Cancelled' }),
  ]);

  assert.equal(grouped['2026-12-18'].length, 2);
  assert.equal(grouped['2026-12-18'][0].title, 'Early Chai');
});

test('getUpcomingChronologicalPlans prioritizes ongoing plan first then chronological upcoming plans', () => {
  const sorted = getUpcomingChronologicalPlans(
    [
      mockActivity({ id: 1, date: '2026-12-22', time: '18:00', status: 'upcoming' }),
      mockActivity({ id: 2, date: '2026-12-14', time: '12:00', status: 'ongoing' }),
      mockActivity({ id: 3, date: '2026-12-16', time: '19:00', status: 'upcoming' }),
      mockActivity({ id: 4, date: '2026-12-10', time: '19:00', status: 'upcoming' }),
    ],
    '2026-12-14'
  );
  assert.deepEqual(
    sorted.map((a) => a.id),
    [2, 3, 1]
  );
});
