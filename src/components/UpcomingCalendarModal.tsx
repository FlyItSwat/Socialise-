import React, { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  List,
  MapPin,
  Plus,
  Users,
  X,
} from 'lucide-react';
import type { ActivitySummary } from '../types.ts';
import {
  buildCalendarMonthGrid,
  formatCalendarMonthTitle,
  formatReadableDateLabel,
  getUpcomingChronologicalPlans,
} from '../utils/calendarPlans.ts';
import { getLocalTodayDateStr } from '../utils/scheduleExperience.ts';
import type { QuickPlanPrefill } from './QuickPlanModal.tsx';

interface UpcomingCalendarModalProps {
  isOpen: boolean;
  activities: ActivitySummary[];
  onClose: () => void;
  onOpenActivity: (activityId: number) => void;
  onCreatePlanOnDate: (prefill: QuickPlanPrefill) => void;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function UpcomingCalendarModal({
  isOpen,
  activities,
  onClose,
  onOpenActivity,
  onCreatePlanOnDate,
}: UpcomingCalendarModalProps) {
  const todayStr = getLocalTodayDateStr();
  const initialDate = useMemo(() => new Date(), []);
  const [viewYear, setViewYear] = useState(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(initialDate.getMonth());
  const [selectedDateStr, setSelectedDateStr] = useState(todayStr);
  const [viewMode, setViewMode] = useState<'month' | 'agenda'>('month');

  const activeAndUpcoming = useMemo(
    () => getUpcomingChronologicalPlans(activities, todayStr),
    [activities, todayStr]
  );

  const cells = useMemo(
    () => buildCalendarMonthGrid(viewYear, viewMonth, activeAndUpcoming, todayStr),
    [viewYear, viewMonth, activeAndUpcoming, todayStr]
  );

  const selectedCell = useMemo(
    () => cells.find((c) => c.dateStr === selectedDateStr) ?? null,
    [cells, selectedDateStr]
  );

  const selectedDayPlans = useMemo(() => {
    if (selectedCell) return selectedCell.plans;
    return activeAndUpcoming.filter((a) => a.date === selectedDateStr);
  }, [selectedCell, activeAndUpcoming, selectedDateStr]);

  if (!isOpen || typeof document === 'undefined') return null;

  const shiftMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    setViewYear(next.getFullYear());
    setViewMonth(next.getMonth());
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Upcoming plans calendar"
      className="fixed inset-0 z-[90] bg-slate-950/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6 animate-fade-in"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-[#FAF9F6] w-full sm:max-w-5xl max-h-[92dvh] flex flex-col overflow-hidden rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl animate-spring-pop">
        {/* Clean Header */}
        <div className="px-6 sm:px-8 py-5 bg-white border-b border-slate-200/80 flex flex-wrap items-center justify-between gap-4 shrink-0">
          <div className="space-y-0.5">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
              Upcoming Plans &amp; Calendar
            </h2>
            <p className="text-xs text-slate-500 tabular-nums">
              {activeAndUpcoming.length} upcoming hangout{activeAndUpcoming.length === 1 ? '' : 's'} scheduled
            </p>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center p-1 rounded-xl bg-slate-100 border border-slate-200/70">
              <button
                type="button"
                onClick={() => setViewMode('month')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  viewMode === 'month' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <CalendarIcon className="h-4 w-4" />
                <span>Month</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('agenda')}
                className={`min-h-[44px] px-3.5 rounded-lg text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                  viewMode === 'agenda' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <List className="h-4 w-4" />
                <span>Agenda</span>
              </button>
            </div>

            <button
              type="button"
              aria-label="Close calendar"
              onClick={onClose}
              className="min-h-[44px] min-w-[44px] rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center justify-center transition-colors shrink-0"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-8">
          {viewMode === 'month' ? (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              {/* Month Grid */}
              <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200/90 p-4 sm:p-5 space-y-4">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-lg font-bold text-slate-900">
                    {formatCalendarMonthTitle(viewYear, viewMonth)}
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const now = new Date();
                        setViewYear(now.getFullYear());
                        setViewMonth(now.getMonth());
                        setSelectedDateStr(todayStr);
                      }}
                      className="min-h-[44px] px-3 rounded-lg border border-slate-200 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50"
                    >
                      Today
                    </button>
                    <button
                      type="button"
                      aria-label="Previous month"
                      onClick={() => shiftMonth(-1)}
                      className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="Next month"
                      onClick={() => shiftMonth(1)}
                      className="min-h-[44px] min-w-[44px] rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-50 flex items-center justify-center"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Weekday Headers */}
                <div className="grid grid-cols-7 gap-1 text-center">
                  {WEEKDAY_LABELS.map((day) => (
                    <div key={day} className="py-1 text-[11px] font-semibold text-slate-400">
                      {day}
                    </div>
                  ))}
                </div>

                {/* Day Cells */}
                <div className="grid grid-cols-7 gap-1.5">
                  {cells.map((cell) => {
                    const isSelected = cell.dateStr === selectedDateStr;
                    const hasPlans = cell.plans.length > 0;
                    const hasLive = cell.plans.some((p) => p.status === 'ongoing');

                    return (
                      <button
                        key={cell.dateStr}
                        type="button"
                        onClick={() => setSelectedDateStr(cell.dateStr)}
                        data-testid={`calendar-day-${cell.dateStr}`}
                        className={`min-h-[56px] sm:min-h-[68px] p-1.5 rounded-xl border text-left flex flex-col justify-between transition-colors ${
                          isSelected
                            ? 'border-[#0B132B] bg-[#0B132B] text-white'
                            : cell.isToday
                            ? 'border-[#FF4D29] bg-[#FF4D29]/5 text-slate-900'
                            : cell.inCurrentMonth
                            ? 'border-slate-100 bg-[#FAF9F6]/60 hover:border-slate-300 text-slate-900'
                            : 'border-transparent bg-transparent text-slate-300 hover:border-slate-200'
                        }`}
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="text-xs font-semibold tabular-nums">{cell.dayNumber}</span>
                          {hasPlans && (
                            <span
                              className={`text-[10px] font-bold tabular-nums ${
                                isSelected ? 'text-[#FF7A59]' : hasLive ? 'text-[#FF4D29]' : 'text-slate-500'
                              }`}
                            >
                              {cell.plans.length}
                            </span>
                          )}
                        </div>
                        {hasPlans && (
                          <div className="space-y-0.5 w-full overflow-hidden">
                            {cell.plans.slice(0, 2).map((p) => (
                              <div
                                key={p.id}
                                className={`text-[10px] leading-tight truncate rounded px-1 py-0.5 font-medium ${
                                  isSelected
                                    ? 'bg-white/15 text-white'
                                    : p.status === 'ongoing'
                                    ? 'bg-[#FF4D29]/15 text-[#C23B1F]'
                                    : 'bg-slate-200/70 text-slate-700'
                                }`}
                              >
                                {p.title}
                              </div>
                            ))}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Selected Date Detail Drawer */}
              <div className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/90 p-5 space-y-4">
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <p className="text-xs text-slate-500">Selected day</p>
                    <h4 className="font-display text-lg font-bold text-slate-900">
                      {formatReadableDateLabel(selectedDateStr)}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCreatePlanOnDate({ date: selectedDateStr });
                    }}
                    className="min-h-[44px] px-4 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Schedule plan</span>
                  </button>
                </div>

                {selectedDayPlans.length === 0 ? (
                  <div className="py-8 text-center space-y-2.5">
                    <p className="text-sm font-semibold text-slate-800">
                      Nothing scheduled for this date yet
                    </p>
                    <p className="text-xs text-slate-500 max-w-xs mx-auto leading-relaxed">
                      Pick a spot and time, or browse another highlighted day on the calendar.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {selectedDayPlans.map((plan) => (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => {
                          onClose();
                          onOpenActivity(plan.id);
                        }}
                        className="w-full text-left rounded-xl border border-slate-200/90 hover:border-slate-400 bg-[#FAF9F6]/60 p-4 space-y-2 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs text-slate-500 tabular-nums">
                          <span>
                            {plan.status === 'ongoing' ? 'Live now' : plan.time} · {plan.category}
                          </span>
                          <span>{plan.budgetPerPerson === 0 ? 'Free' : `₹${plan.budgetPerPerson}`}</span>
                        </div>
                        <p className="text-sm font-bold text-slate-900 leading-snug">{plan.title}</p>
                        <div className="flex items-center gap-3 text-xs text-slate-500">
                          <span className="inline-flex items-center gap-1 truncate">
                            <MapPin className="h-3.5 w-3.5 shrink-0" />
                            <span className="truncate">{plan.location}</span>
                          </span>
                          <span className="inline-flex items-center gap-1 shrink-0 tabular-nums">
                            <Users className="h-3.5 w-3.5" />
                            <span>
                              {plan.participantCount}/{plan.maxParticipants}
                            </span>
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
          ) : (
            /* Chronological Agenda View */
            <div className="max-w-3xl mx-auto space-y-3">
              {activeAndUpcoming.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center space-y-3">
                  <p className="font-display text-lg font-bold text-slate-900">No upcoming plans yet</p>
                  <p className="text-sm text-slate-500">
                    Schedule a coffee, turf match, or group outing to see your agenda here.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onCreatePlanOnDate({ date: todayStr });
                    }}
                    className="min-h-[44px] px-5 rounded-xl bg-[#FF4D29] hover:bg-[#E63E1C] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Create upcoming plan</span>
                  </button>
                </div>
              ) : (
                activeAndUpcoming.map((plan) => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenActivity(plan.id);
                    }}
                    className="w-full text-left bg-white rounded-2xl border border-slate-200/90 hover:border-slate-400 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 transition-colors"
                  >
                    <div className="space-y-1.5 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 tabular-nums">
                        <span className={plan.status === 'ongoing' ? 'text-[#FF4D29] font-semibold' : ''}>
                          {formatReadableDateLabel(plan.date)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>{plan.status === 'ongoing' ? 'Live now' : plan.time}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{plan.category}</span>
                      </div>
                      <h3 className="font-display text-base sm:text-lg font-bold text-slate-900 truncate">
                        {plan.title}
                      </h3>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5 truncate">
                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{plan.location}</span>
                      </p>
                    </div>
                    <div className="flex items-center gap-4 shrink-0 text-xs font-semibold text-slate-700 tabular-nums">
                      <span>
                        {plan.participantCount}/{plan.maxParticipants} going
                      </span>
                      <span className="text-slate-900">
                        {plan.budgetPerPerson === 0 ? 'Free' : `₹${plan.budgetPerPerson}`}
                      </span>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
