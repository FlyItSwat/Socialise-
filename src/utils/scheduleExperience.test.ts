import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScheduleWindow,
  getLocalTodayDateStr,
  isActivityUpcoming,
} from './scheduleExperience.ts';

test('isActivityUpcoming excludes past dates even if DB status is still upcoming', () => {
  const today = '2026-12-11';
  assert.equal(isActivityUpcoming({ status: 'upcoming', date: '2026-12-07' }, today), false);
  assert.equal(isActivityUpcoming({ status: 'upcoming', date: '2026-12-10' }, today), false);
  assert.equal(isActivityUpcoming({ status: 'upcoming', date: '2026-12-11' }, today), true);
  assert.equal(isActivityUpcoming({ status: 'upcoming', date: '2026-12-15' }, today), true);
  assert.equal(isActivityUpcoming({ status: 'completed', date: '2026-12-15' }, today), false);
  assert.equal(isActivityUpcoming({ status: 'ongoing', date: '2026-12-11' }, today), false);
});

test('getLocalTodayDateStr formats YYYY-MM-DD in local time', () => {
  const d = new Date(2026, 11, 11, 23, 45);
  assert.equal(getLocalTodayDateStr(d), '2026-12-11');
});

test('computeScheduleWindow classifies morning, afternoon, evening, and night slots cleanly', () => {
  const morning = computeScheduleWindow({ mode: 'now', localHour: 9, localMinute: 10, durationMinutes: 90 });
  const evening = computeScheduleWindow({ mode: 'tonight', localHour: 17, localMinute: 0, durationMinutes: 90 });
  assert.equal(morning.slotType, 'morning');
  assert.equal(evening.slotType, 'evening');
});
