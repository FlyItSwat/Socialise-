export type ScheduleMode = 'now' | 'later_today' | 'tonight' | 'weekend';

export interface ScheduleWindow {
  mode: ScheduleMode;
  slotType: 'morning' | 'afternoon' | 'evening' | 'night';
  startHour: number;
  startMinute: number;
  windowLabel: string;
  shortLabel: string;
}

export function formatTime12h(hour24: number, minute: number): string {
  const normalizedH = ((Math.floor(hour24) % 24) + 24) % 24;
  const normalizedM = Math.max(0, Math.min(59, Math.floor(minute)));
  const suffix = normalizedH >= 12 ? 'PM' : 'AM';
  const h12 = normalizedH % 12 === 0 ? 12 : normalizedH % 12;
  const mm = String(normalizedM).padStart(2, '0');
  return `${h12}:${mm} ${suffix}`;
}

export function getLocalTodayDateStr(referenceDate = new Date()): string {
  const yyyy = referenceDate.getFullYear();
  const mm = String(referenceDate.getMonth() + 1).padStart(2, '0');
  const dd = String(referenceDate.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function isActivityUpcoming(
  act: { status?: string | null; date?: string | null },
  todayStr: string = getLocalTodayDateStr()
): boolean {
  if (act.status !== 'upcoming') return false;
  const datePart = typeof act.date === 'string' ? act.date.trim().slice(0, 10) : '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    return datePart >= todayStr;
  }
  return true;
}

export function computeScheduleWindow(params: {
  mode: ScheduleMode;
  localHour: number;
  localMinute: number;
  durationMinutes: number;
}): ScheduleWindow {
  const duration = Math.max(30, Math.min(360, Math.round(params.durationMinutes || 90)));
  const curHour = Math.max(0, Math.min(23, Math.floor(params.localHour)));
  const curMin = Math.max(0, Math.min(59, Math.floor(params.localMinute)));

  let startTotalMin = curHour * 60 + curMin;

  if (params.mode === 'now') {
    // Round up to next 5-minute mark for immediate departure
    const rem = startTotalMin % 5;
    startTotalMin = rem === 0 ? startTotalMin + 5 : startTotalMin + (5 - rem);
  } else if (params.mode === 'later_today') {
    // At least 3 hours later, or 4:30 PM if currently morning
    const targetLater = Math.max(curHour * 60 + 180, 16 * 60 + 30);
    startTotalMin = Math.min(targetLater, 20 * 60 + 30);
  } else if (params.mode === 'tonight') {
    startTotalMin = Math.max(curHour * 60 + 60, 19 * 60 + 30);
    if (curHour >= 22) startTotalMin = 22 * 60;
  } else {
    // Weekend: ideal afternoon golden-hour or morning session
    startTotalMin = 16 * 60 + 30;
  }

  const startHour = Math.floor(startTotalMin / 60) % 24;
  const startMinute = startTotalMin % 60;
  const endTotalMin = startTotalMin + duration;
  const endHour = Math.floor(endTotalMin / 60) % 24;
  const endMinute = endTotalMin % 60;

  const slotType: ScheduleWindow['slotType'] =
    startHour < 12 ? 'morning' : startHour < 17 ? 'afternoon' : startHour < 21 ? 'evening' : 'night';

  const prefix =
    params.mode === 'now'
      ? 'Right Now'
      : params.mode === 'later_today'
      ? 'Later Today'
      : params.mode === 'tonight'
      ? 'Tonight'
      : 'This Weekend';

  const rangeStr = `${formatTime12h(startHour, startMinute)} – ${formatTime12h(endHour, endMinute)}`;
  return {
    mode: params.mode,
    slotType,
    startHour,
    startMinute,
    windowLabel: `${prefix} · ${rangeStr}`,
    shortLabel: `${prefix} · ${duration}m`,
  };
}

export function buildStepTimestamp(
  startHour: number,
  startMinute: number,
  offsetMinutes: number
): string {
  const total = startHour * 60 + startMinute + Math.max(0, Math.round(offsetMinutes));
  return formatTime12h(Math.floor(total / 60) % 24, total % 60);
}

export function formatDistanceLabel(km?: number | null): string {
  if (typeof km !== 'number' || !Number.isFinite(km) || km < 0) return 'Nearby';
  if (km < 1) {
    const meters = Math.max(50, Math.round((km * 1000) / 50) * 50);
    return `${meters} m away`;
  }
  return `${km.toFixed(1)} km away`;
}

export function synthesizeAiCuratorReason(params: {
  locality: string;
  scheduleWindow: ScheduleWindow;
  budgetPerPerson: number;
  durationMinutes: number;
  vibeLabel: string;
  companyLabel: string;
  realVenueNames: string[];
  isRainy?: boolean;
}): string {
  const spotsText =
    params.realVenueNames.length > 0
      ? `anchored around real places (${params.realVenueNames.slice(0, 3).join(', ')})`
      : `anchored around live local venues in ${params.locality}`;
  const budgetText = params.budgetPerPerson === 0 ? 'zero-spend (Free)' : `under ₹${params.budgetPerPerson}/person`;
  const weatherNote = params.isRainy ? ' prioritizing sheltered indoor spots for current rain' : '';

  return `Recommended for ${params.companyLabel} in ${params.locality} for ${params.scheduleWindow.windowLabel} (${params.durationMinutes} min, ${budgetText}) — ${spotsText} matching "${params.vibeLabel}"${weatherNote}.`;
}
