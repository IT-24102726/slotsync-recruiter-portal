import {
  AlertCircle,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  RefreshCw,
  Search,
  X,
} from 'lucide-react';
import { Booking, BookingType } from '../types/booking';
import {
  addDaysToIsoDate,
  formatDisplayDate,
  getColomboClockParts,
  toMinutes,
} from '../utils/colomboTime';
import { BookingCard } from './BookingCard';

export type TypeFilter = 'ALL' | BookingType;

interface SchedulePanelProps {
  selectedDate: string;
  onDateChange: (newDate: string) => void;
  bookings: Booking[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onDelete: (id: number) => Promise<void>;
  onOpenWorkspace: (booking: Booking) => void;
  typeFilter: TypeFilter;
  onTypeFilterChange: (filter: TypeFilter) => void;
  searchQuery: string;
  onSearchQueryChange: (query: string) => void;
  onFocusForm: () => void;
  now: Date;
}

export function SchedulePanel({
  selectedDate,
  onDateChange,
  bookings,
  loading,
  error,
  onRetry,
  onDelete,
  onOpenWorkspace,
  typeFilter,
  onTypeFilterChange,
  searchQuery,
  onSearchQueryChange,
  onFocusForm,
  now,
}: SchedulePanelProps) {
  const clock = getColomboClockParts(now);
  const isToday = selectedDate === clock.dateIso;

  const interviewCount = bookings.filter((b) => b.type === 'INTERVIEW').length;
  const meetingCount = bookings.filter((b) => b.type === 'MEETING').length;

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredBookings = bookings.filter((booking) => {
    if (typeFilter !== 'ALL' && booking.type !== typeFilter) {
      return false;
    }
    if (normalizedQuery) {
      const titleMatch = booking.title.toLowerCase().includes(normalizedQuery);
      const attendeeMatch = (booking.attendeeName ?? '')
        .toLowerCase()
        .includes(normalizedQuery);
      return titleMatch || attendeeMatch;
    }
    return true;
  });

  const nextUpcomingId = isToday
    ? bookings.find((b) => toMinutes(b.startTime) > clock.minutesSinceMidnight)?.id ?? null
    : null;

  return (
    <section id="schedule-section" className="space-y-4">
      {/* Date Navigation & Filters Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900">
                Daily Shared Schedule
              </h2>
              {isToday && (
                <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-semibold text-blue-700">
                  Today
                </span>
              )}
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                {bookings.length} {bookings.length === 1 ? 'slot' : 'slots'}
              </span>
            </div>
            <p className="mt-0.5 text-sm text-slate-500">
              {formatDisplayDate(selectedDate)}
            </p>
          </div>

          {/* Date Controls */}
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-50 p-1">
              <button
                type="button"
                onClick={() => onDateChange(addDaysToIsoDate(selectedDate, -1))}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white hover:shadow-2xs"
                aria-label="Previous day"
              >
                <ChevronLeft className="h-4 w-4" />
                <span>Prev</span>
              </button>
              <button
                type="button"
                onClick={() => onDateChange(clock.dateIso)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                  isToday
                    ? 'bg-blue-600 text-white shadow-2xs'
                    : 'text-slate-700 hover:bg-white hover:shadow-2xs'
                }`}
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => onDateChange(addDaysToIsoDate(selectedDate, 1))}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-white hover:shadow-2xs"
                aria-label="Next day"
              >
                <span>Next</span>
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <input
              type="date"
              value={selectedDate}
              onChange={(e) => {
                if (e.target.value) onDateChange(e.target.value);
              }}
              aria-label="Select schedule date"
              className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow-2xs focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>
        </div>

        {/* Filter Pills & Search */}
        <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                { key: 'ALL', label: `All (${bookings.length})` },
                { key: 'INTERVIEW', label: `Interviews (${interviewCount})` },
                { key: 'MEETING', label: `Meetings (${meetingCount})` },
              ] as const
            ).map((pill) => {
              const active = typeFilter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => onTypeFilterChange(pill.key)}
                  className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'bg-blue-600 text-white'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-64">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchQueryChange(e.target.value)}
              placeholder="Search title or attendee..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-1.5 pl-9 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchQueryChange('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Error State */}
      {error && (
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <div className="flex items-center gap-2.5">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200 hover:bg-rose-100/50"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            Retry
          </button>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="space-y-3">
          {[1, 2, 3].map((item) => (
            <div
              key={item}
              className="h-32 animate-pulse rounded-2xl border border-slate-200 bg-white p-5"
            >
              <div className="flex gap-2">
                <div className="h-5 w-20 rounded-full bg-slate-200" />
                <div className="h-5 w-14 rounded-full bg-slate-100" />
              </div>
              <div className="mt-3 h-4 w-44 rounded bg-slate-200" />
              <div className="mt-2 h-5 w-64 rounded bg-slate-100" />
            </div>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && bookings.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center shadow-2xs">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
            <CalendarDays className="h-7 w-7" />
          </div>
          <h3 className="mt-4 text-base font-bold text-slate-900">
            No slots booked for {formatDisplayDate(selectedDate)}
          </h3>
          <p className="mt-1 max-w-sm text-sm text-slate-500">
            The shared schedule is completely open. Reserve an interview or team meeting slot in Asia/Colombo time.
          </p>
          <button
            type="button"
            onClick={onFocusForm}
            className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700"
          >
            <Plus className="h-4 w-4" />
            Book First Slot
          </button>
        </div>
      )}

      {/* Filtered Empty State */}
      {!loading && !error && bookings.length > 0 && filteredBookings.length === 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-semibold text-slate-800">
            No bookings match your current filter or search.
          </p>
          <button
            type="button"
            onClick={() => {
              onTypeFilterChange('ALL');
              onSearchQueryChange('');
            }}
            className="mt-3 text-xs font-semibold text-blue-600 hover:text-blue-700"
          >
            Reset filters
          </button>
        </div>
      )}

      {/* Bookings List */}
      {!loading && filteredBookings.length > 0 && (
        <div className="space-y-3">
          {filteredBookings.map((booking) => (
            <BookingCard
              key={booking.id}
              booking={booking}
              isToday={isToday}
              colomboMinutes={clock.minutesSinceMidnight}
              isNextUpcoming={booking.id === nextUpcomingId}
              onDelete={onDelete}
              onOpenWorkspace={onOpenWorkspace}
            />
          ))}
        </div>
      )}
    </section>
  );
}
