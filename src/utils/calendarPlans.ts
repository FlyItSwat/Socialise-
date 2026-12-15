import type { ActivitySummary } from '../types.ts';
import { getLocalTodayDateStr, isActivityUpcoming } from './scheduleExperience.ts';

export interface CalendarDayCell {
  dateStr: string;
  dayNumber: number;
  inCurrentMonth: boolean;
  isToday: boolean;
  plans: ActivitySummary[];
}

export function formatCalendarMonthTitle(year: number, monthZeroIndexed: number): string {
  const dt = new Date(year, monthZeroIndexed, 1);
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export function formatReadableDateLabel(dateStr: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export function groupActivitiesByDate(activities: ActivitySummary[]): Record<string, ActivitySummary[]> {
  const map: Record<string, ActivitySummary[]> = {};
  for (const act of activities) {
    if (!act || act.status === 'cancelled' || act.status === 'completed') continue;
    const key = typeof act.date === 'string' ? act.date.trim().slice(0, 10) : '';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    if (!map[key]) map[key] = [];
    map[key].push(act);
  }
  for (const key of Object.keys(map)) {
    map[key].sort((a, b) => (a.time || '').localeCompare(b.time || ''));
  }
  return map;
}

export function getUpcomingChronologicalPlans(
  activities: ActivitySummary[],
  todayStr: string = getLocalTodayDateStr()
): ActivitySummary[] {
  return activities
    .filter((a) => isActivityUpcoming(a, todayStr) || a.status === 'ongoing')
    .slice()
    .sort((a, b) => {
      if (a.status === 'ongoing' && b.status !== 'ongoing') return -1;
      if (b.status === 'ongoing' && a.status !== 'ongoing') return 1;
      const dateCmp = (a.date || '').localeCompare(b.date || '');
      if (dateCmp !== 0) return dateCmp;
      return (a.time || '').localeCompare(b.time || '');
    });
}

export function buildCalendarMonthGrid(
  year: number,
  monthZeroIndexed: number,
  activities: ActivitySummary[],
  todayStr: string = getLocalTodayDateStr()
): CalendarDayCell[] {
  const byDate = groupActivitiesByDate(activities);
  const firstOfMonth = new Date(year, monthZeroIndexed, 1);
  const startWeekday = firstOfMonth.getDay(); // 0 = Sunday
  const daysInMonth = new Date(year, monthZeroIndexed + 1, 0).getDate();
  const totalCells = startWeekday + daysInMonth > 35 ? 42 : 35;

  const cells: CalendarDayCell[] = [];
  for (let idx = 0; idx < totalCells; idx++) {
    const dayOffset = idx - startWeekday + 1;
    const cellDate = new Date(year, monthZeroIndexed, dayOffset);
    const yyyy = cellDate.getFullYear();
    const mm = String(cellDate.getMonth() + 1).padStart(2, '0');
    const dd = String(cellDate.getDate()).padStart(2, '0');
    const dateStr = `${yyyy}-${mm}-${dd}`;
    cells.push({
      dateStr,
      dayNumber: cellDate.getDate(),
      inCurrentMonth:
        cellDate.getFullYear() === year && cellDate.getMonth() === monthZeroIndexed,
      isToday: dateStr === todayStr,
      plans: byDate[dateStr] ?? [],
    });
  }
  return cells;
}
