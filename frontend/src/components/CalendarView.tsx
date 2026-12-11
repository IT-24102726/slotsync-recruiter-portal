import { useEffect, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Moon,
  Plus,
} from 'lucide-react';
import { getHolidayByDate, getHolidaysByMonth } from '../data/holidays';
import { Booking } from '../types/booking';
import { formatTime12h } from '../utils/colomboTime';

interface CalendarViewProps {
  selectedDate: string;
  todayIso: string;
  bookingsByDate: Record<string, Booking[]>;
  onLoadDateBookings: (dateIso: string) => Promise<void>;
  onLoadMonthBookings: (year: number, month1Based: number) => Promise<void>;
  onToggleComplete: (booking: Booking) => Promise<void>;
  onOpenInOverview: (dateIso: string, focusForm?: boolean) => void;
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

function parseYearMonth(dateIso: string): { year: number; month: number } {
  const [y, m] = dateIso.split('-').map(Number);
  return {
    year: Number.isFinite(y) ? y : 2026,
    month: Number.isFinite(m) ? m : 12,
  };
}

function formatMonthTitle(year: number, month: number): string {
  const utc = new Date(Date.UTC(year, month - 1, 1));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(utc);
}

function formatShortDate(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(utc);
}

function formatInspectedDateHeading(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(utc);
}

export function CalendarView({
  selectedDate,
  todayIso,
  bookingsByDate,
  onLoadDateBookings,
  onLoadMonthBookings,
  onToggleComplete,
  onOpenInOverview,
}: CalendarViewProps) {
  const initialDate = selectedDate >= todayIso ? selectedDate : todayIso;
  const initialYM = parseYearMonth(initialDate);

  const [inspectedDate, setInspectedDate] = useState<string>(initialDate);
  const [viewYear, setViewYear] = useState<number>(initialYM.year);
  const [viewMonth, setViewMonth] = useState<number>(initialYM.month);
  const [loadingInspected, setLoadingInspected] = useState<boolean>(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);

  useEffect(() => {
    void onLoadMonthBookings(viewYear, viewMonth);
  }, [viewYear, viewMonth, onLoadMonthBookings]);

  const handleSelectCell = async (dateIso: string) => {
    if (dateIso < todayIso) return;
    setInspectedDate(dateIso);
    setLoadingInspected(true);
    try {
      await onLoadDateBookings(dateIso);
    } finally {
      setLoadingInspected(false);
    }
  };

  const stepMonth = (delta: number) => {
    const shifted = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1));
    setViewYear(shifted.getUTCFullYear());
    setViewMonth(shifted.getUTCMonth() + 1);
  };

  const jumpToCurrentMonth = () => {
    const current = parseYearMonth(todayIso);
    setViewYear(current.year);
    setViewMonth(current.month);
    void handleSelectCell(todayIso);
  };

  const handleToggle = async (booking: Booking) => {
    setTogglingId(booking.id);
    try {
      await onToggleComplete(booking);
    } finally {
      setTogglingId(null);
    }
  };

  const firstDayOfWeek = new Date(Date.UTC(viewYear, viewMonth - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(viewYear, viewMonth, 0)).getUTCDate();
  const totalCells = Math.ceil((firstDayOfWeek + daysInMonth) / 7) * 7;

  const monthHolidays = getHolidaysByMonth(viewYear, viewMonth);
  const inspectedBookings = [...(bookingsByDate[inspectedDate] ?? [])].sort((a, b) =>
    a.startTime.localeCompare(b.startTime) || a.endTime.localeCompare(b.endTime)
  );

  return (
    <section className="space-y-5">
      {/* Header & Legend Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <CalendarDays className="h-5 w-5 text-blue-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Calendar — Poya Days &amp; Public Holidays
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Browse months in Asia/Colombo time. Select today or a future date to inspect its schedule and completion status.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => stepMonth(-1)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white hover:shadow-2xs"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Prev Month</span>
              </button>
              <button
                type="button"
                onClick={jumpToCurrentMonth}
                className="rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700"
              >
                Current Month
              </button>
              <button
                type="button"
                onClick={() => stepMonth(1)}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white hover:shadow-2xs"
              >
                <span>Next Month</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Legend */}
        <div className="mt-4 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-3.5 text-xs">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
            <Moon className="h-3.5 w-3.5 text-amber-600" />
            Full Moon Poya Day
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-1 font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
            <CalendarOff className="h-3.5 w-3.5 text-rose-600" />
            Public Holiday
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-blue-600 bg-blue-50 px-2.5 py-1 font-semibold text-blue-700">
            Today (Asia/Colombo)
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
            Completed Day
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50/80 px-2.5 py-1 font-medium text-slate-400">
            Past Date (Read-Only)
          </span>
        </div>
      </div>

      {/* Calendar Grid + Right Side Cards */}
      <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-12">
        <div className="xl:col-span-8 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-900">
              {formatMonthTitle(viewYear, viewMonth)}
            </h3>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
              {monthHolidays.length} {monthHolidays.length === 1 ? 'holiday' : 'holidays'}
            </span>
          </div>

          <div className="grid grid-cols-7 gap-1.5 text-center text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            {WEEKDAYS.map((day) => (
              <div key={day} className="py-1.5">
                {day}
              </div>
            ))}
          </div>

          <div className="mt-1 grid grid-cols-7 gap-1.5">
            {Array.from({ length: totalCells }).map((_, idx) => {
              const dayNumber = idx - firstDayOfWeek + 1;
              if (dayNumber < 1 || dayNumber > daysInMonth) {
                return (
                  <div
                    key={`empty-${idx}`}
                    className="min-h-[96px] rounded-xl border border-transparent bg-slate-50/40 sm:min-h-[110px]"
                  />
                );
              }

              const dateIso = `${viewYear}-${String(viewMonth).padStart(2, '0')}-${String(
                dayNumber
              ).padStart(2, '0')}`;
              const holiday = getHolidayByDate(dateIso);
              const isPast = dateIso < todayIso;
              const isToday = dateIso === todayIso;
              const isInspected = dateIso === inspectedDate && !isPast;
              const isPoya = holiday?.type === 'POYA';
              const isPublic = holiday?.type === 'PUBLIC';

              const dayBookings = bookingsByDate[dateIso] ?? [];
              const slotCount = dayBookings.length;
              const isAllCompleted =
                slotCount > 0 && dayBookings.every((booking) => booking.completed);

              return (
                <button
                  key={dateIso}
                  type="button"
                  disabled={isPast}
                  aria-disabled={isPast}
                  title={
                    isPast
                      ? holiday
                        ? `${holiday.name} — Past dates cannot be selected for booking`
                        : 'Past dates cannot be selected for booking'
                      : holiday
                        ? `${holiday.name} (${dateIso})`
                        : `Inspect ${dateIso}`
                  }
                  onClick={() => {
                    if (!isPast) {
                      void handleSelectCell(dateIso);
                    }
                  }}
                  className={`group flex min-h-[96px] flex-col items-start justify-between rounded-xl border p-2 text-left transition sm:min-h-[110px] ${
                    isPast
                      ? 'cursor-not-allowed border-slate-200/70 bg-slate-50/80 text-slate-400'
                      : isInspected
                        ? 'border-blue-600 ring-2 ring-blue-600 bg-blue-50/60 text-slate-900'
                        : isToday
                          ? 'border-2 border-blue-600 bg-blue-50 text-blue-700 hover:bg-blue-100/60'
                          : isPoya
                            ? 'border-amber-200 bg-amber-50/40 hover:border-blue-400'
                            : isPublic
                              ? 'border-rose-200 bg-rose-50/35 hover:border-blue-400'
                              : 'border-slate-200 bg-white hover:border-blue-400 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex w-full items-center justify-between gap-1">
                    <span
                      className={`inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold tabular-nums ${
                        isPast
                          ? 'text-slate-400'
                          : isToday
                            ? 'bg-blue-600 text-white'
                            : isInspected
                              ? 'bg-blue-600 text-white'
                              : 'text-slate-800 group-hover:text-blue-700'
                      }`}
                    >
                      {dayNumber}
                    </span>

                    {isToday && (
                      <span className="hidden rounded-full bg-blue-100 px-1.5 py-0.5 text-[10px] font-bold text-blue-700 sm:inline">
                        Today
                      </span>
                    )}
                  </div>

                  <div className="mt-1.5 w-full space-y-1">
                    {holiday && (
                      <span
                        className={`inline-flex w-full items-center gap-1 rounded-md px-1.5 py-1 text-[10px] font-semibold leading-tight ${
                          isPast
                            ? isPoya
                              ? 'bg-amber-100/60 text-amber-700/80'
                              : 'bg-rose-100/60 text-rose-700/80'
                            : isPoya
                              ? 'bg-amber-100/90 text-amber-900'
                              : 'bg-rose-100/90 text-rose-800'
                        }`}
                      >
                        {isPoya ? (
                          <Moon className="h-3 w-3 shrink-0" />
                        ) : (
                          <CalendarOff className="h-3 w-3 shrink-0" />
                        )}
                        <span className="line-clamp-2">{holiday.name}</span>
                      </span>
                    )}

                    {slotCount > 0 &&
                      (isAllCompleted ? (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                            isPast
                              ? 'border-emerald-200/70 bg-emerald-50/60 text-emerald-700/80'
                              : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          <CheckCircle2 className="h-3 w-3 shrink-0" />
                          <span>Completed</span>
                        </span>
                      ) : (
                        <span
                          className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold ${
                            isPast
                              ? 'bg-slate-200/70 text-slate-500'
                              : 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/15'
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isPast ? 'bg-slate-400' : 'bg-blue-600'
                            }`}
                          />
                          <span>
                            {slotCount} {slotCount === 1 ? 'slot' : 'slots'}
                          </span>
                        </span>
                      ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right Side Panel: Holidays Card + Schedule Card */}
        <div className="xl:col-span-4 space-y-5">
          {/* Card 1: Holidays in [Month Year] */}
          <aside className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <h3 className="text-base font-bold text-slate-900">
              Holidays in {formatMonthTitle(viewYear, viewMonth)}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">
              Upcoming holiday dates can be clicked to inspect their schedule.
            </p>

            {monthHolidays.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50 p-5 text-center">
                <CalendarDays className="mx-auto h-5 w-5 text-slate-400" />
                <p className="mt-2 text-xs font-medium text-slate-600">
                  No Poya Days or Public Holidays in this month.
                </p>
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {monthHolidays.map((holiday) => {
                  const isPoya = holiday.type === 'POYA';
                  const isPastHoliday = holiday.date < todayIso;
                  const isSelectedHoliday = holiday.date === inspectedDate;
                  return (
                    <li key={holiday.date}>
                      <button
                        type="button"
                        disabled={isPastHoliday}
                        aria-disabled={isPastHoliday}
                        title={
                          isPastHoliday
                            ? 'Past dates cannot be selected for booking'
                            : `Inspect ${holiday.date}`
                        }
                        onClick={() => {
                          if (!isPastHoliday) {
                            void handleSelectCell(holiday.date);
                          }
                        }}
                        className={`flex w-full items-start gap-3 rounded-xl border p-3 text-left transition ${
                          isPastHoliday
                            ? 'cursor-not-allowed border-slate-200/70 bg-slate-50/80 opacity-70'
                            : isSelectedHoliday
                              ? 'border-blue-600 bg-blue-50/50 ring-1 ring-blue-600'
                              : 'border-slate-200 bg-slate-50/60 hover:border-blue-300 hover:bg-blue-50/40'
                        }`}
                      >
                        <div
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            isPoya
                              ? 'bg-amber-100 text-amber-700'
                              : 'bg-rose-100 text-rose-700'
                          }`}
                        >
                          {isPoya ? (
                            <Moon className="h-4 w-4" />
                          ) : (
                            <CalendarOff className="h-4 w-4" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold tabular-nums text-slate-800">
                              {formatShortDate(holiday.date)}
                            </span>
                            <span
                              className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                                isPoya
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-rose-100 text-rose-800'
                              }`}
                            >
                              {isPoya ? 'Poya Day' : 'Public Holiday'}
                            </span>
                          </div>
                          <p className="mt-1 text-xs font-semibold text-slate-700">
                            {holiday.name}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </aside>

          {/* Card 2: Schedule for [Selected Date] */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 shadow-2xs">
            <div className="flex flex-col gap-2 border-b border-slate-100 pb-3.5">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      Schedule for {formatInspectedDateHeading(inspectedDate)}
                    </h3>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                      {inspectedBookings.length}{' '}
                      {inspectedBookings.length === 1 ? 'slot' : 'slots'}
                    </span>
                  </div>
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => onOpenInOverview(inspectedDate, false)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 transition hover:text-blue-700"
                >
                  <span>Open in Overview</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            {loadingInspected ? (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-slate-500">
                <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                <span>Loading schedule...</span>
              </div>
            ) : inspectedBookings.length === 0 ? (
              <div className="mt-4 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-5 text-center">
                <p className="text-xs font-medium text-slate-600">
                  No interviews or meetings scheduled for this date.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenInOverview(inspectedDate, true)}
                  className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Book a Slot</span>
                </button>
              </div>
            ) : (
              <ul className="mt-4 space-y-2.5">
                {inspectedBookings.map((booking) => {
                  const isInterview = booking.type === 'INTERVIEW';
                  const isToggling = togglingId === booking.id;
                  return (
                    <li
                      key={booking.id}
                      className={`rounded-xl border p-3 transition ${
                        booking.completed
                          ? 'border-emerald-200/80 bg-emerald-50/30'
                          : 'border-slate-200 bg-slate-50/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-bold tabular-nums text-blue-700">
                              {formatTime12h(booking.startTime)} – {formatTime12h(booking.endTime)}
                            </span>
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                isInterview
                                  ? 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20'
                                  : 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20'
                              }`}
                            >
                              {isInterview ? 'Interview' : 'Meeting'}
                            </span>
                          </div>
                          <p
                            className={`text-xs font-semibold break-words ${
                              booking.completed
                                ? 'line-through text-slate-400'
                                : 'text-slate-900'
                            }`}
                          >
                            {booking.title}
                          </p>
                        </div>

                        <button
                          type="button"
                          disabled={isToggling}
                          onClick={() => void handleToggle(booking)}
                          className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-60 ${
                            booking.completed
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100/70'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700'
                          }`}
                        >
                          {isToggling ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          <span>{booking.completed ? 'Completed' : 'Complete'}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </section>
  );
}
