import { useCallback, useEffect, useRef, useState } from 'react';
import { Calendar, Clock, Info, Moon, UserCheck, Users } from 'lucide-react';
import {
  deleteBooking,
  fetchBookingsByDate,
  fetchNextAvailableSlot,
  toggleBookingCompletion,
} from './api/bookingsApi';
import { BookingForm, BookingFormHandle } from './components/BookingForm';
import { CalendarView } from './components/CalendarView';
import {
  ActiveReminderAlert,
  ReminderPopupCard,
} from './components/ReminderPopupCard';
import { SchedulePanel, TypeFilter } from './components/SchedulePanel';
import { Sidebar, SidebarNavId } from './components/Sidebar';
import { TopBar } from './components/TopBar';
import { WorkspaceView } from './components/WorkspaceView';
import { getHolidayByDate } from './data/holidays';
import { Booking, TimeSlot } from './types/booking';
import {
  findLocalNextFreeSlot,
  formatTime12h,
  getColomboClockParts,
  getColomboTodayIso,
  getEarliestSearchMinutesForDate,
  toMinutes,
} from './utils/colomboTime';
import {
  getNotificationPermission,
  getUpcomingTodayBookings,
  loadFiredReminderKeys,
  playReminderChime,
  saveFiredReminderKeys,
  sendBrowserNotification,
} from './utils/reminderUtils';

export function App() {
  const [now, setNow] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<string>(() => getColomboTodayIso());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [bookingsByDate, setBookingsByDate] = useState<Record<string, Booking[]>>({});
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');

  const [nextFreeSlot, setNextFreeSlot] = useState<TimeSlot | null>(null);
  const [loadingNextFree, setLoadingNextFree] = useState<boolean>(true);

  const [activeNav, setActiveNav] = useState<SidebarNavId>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const [workspaceBookingId, setWorkspaceBookingId] = useState<number | null>(null);

  const [notificationPermission, setNotificationPermission] = useState<
    NotificationPermission | 'unsupported'
  >(() => getNotificationPermission());
  const [activeReminderAlert, setActiveReminderAlert] =
    useState<ActiveReminderAlert | null>(null);

  const bookingFormRef = useRef<BookingFormHandle>(null);
  const firedRemindersRef = useRef<Set<string>>(loadFiredReminderKeys());

  // Live 1-second tick for Asia/Colombo header clock and Live Now / Starts in indicators
  useEffect(() => {
    const timer = window.setInterval(() => {
      setNow(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const loadScheduleData = useCallback(async (dateIso: string) => {
    setLoading(true);
    setLoadingNextFree(true);
    setError(null);
    const currentIso = getColomboTodayIso();
    try {
      const [bookingsData, nextSlotData] = await Promise.all([
        fetchBookingsByDate(dateIso),
        dateIso < currentIso
          ? Promise.resolve(null)
          : fetchNextAvailableSlot(dateIso, 30).catch(() => null),
      ]);
      setBookings(bookingsData);
      setBookingsByDate((prev) => ({
        ...prev,
        [dateIso]: bookingsData,
      }));
      setNextFreeSlot(nextSlotData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to load shared schedule from backend.'
      );
    } finally {
      setLoading(false);
      setLoadingNextFree(false);
    }
  }, []);

  useEffect(() => {
    void loadScheduleData(selectedDate);
  }, [selectedDate, loadScheduleData]);

  // Keep today's Asia/Colombo bookings fetched even when browsing other dates
  const currentColomboClock = getColomboClockParts(now);
  const todayIso = currentColomboClock.dateIso;

  useEffect(() => {
    if (selectedDate !== todayIso && bookingsByDate[todayIso] === undefined) {
      void fetchBookingsByDate(todayIso)
        .then((list) => {
          setBookingsByDate((prev) => ({ ...prev, [todayIso]: list }));
        })
        .catch(() => {});
    }
  }, [todayIso, selectedDate, bookingsByDate]);

  const todayAllBookings = bookingsByDate[todayIso] ?? [];
  const todayReminders = getUpcomingTodayBookings(
    todayAllBookings,
    todayIso,
    currentColomboClock.minutesSinceMidnight
  );

  // Real-time 10-second reminder engine for 15-minute warnings and start-time alerts
  const todayBookingsRef = useRef<Booking[]>(todayAllBookings);
  todayBookingsRef.current = todayAllBookings;

  const evaluateReminders = useCallback(() => {
    const clock = getColomboClockParts(new Date());
    const activeToday = getUpcomingTodayBookings(
      todayBookingsRef.current,
      clock.dateIso,
      clock.minutesSinceMidnight
    );

    for (const booking of activeToday) {
      const startMin = toMinutes(booking.startTime);
      const minsLeft = startMin - clock.minutesSinceMidnight;

      if (minsLeft === 0) {
        const startKey = `start:${booking.id}:${booking.bookingDate}:${booking.startTime}`;
        if (!firedRemindersRef.current.has(startKey)) {
          firedRemindersRef.current.add(startKey);
          saveFiredReminderKeys(firedRemindersRef.current);

          sendBrowserNotification(
            `Starting Now: ${booking.title}`,
            `${booking.title} (${booking.startTime} - ${booking.endTime} Asia/Colombo)`
          );
          playReminderChime();
          setActiveReminderAlert({
            id: startKey,
            badge: 'Starting Now',
            variant: 'live',
            title: booking.title,
            timeWindow: `${formatTime12h(booking.startTime)} – ${formatTime12h(booking.endTime)} Asia/Colombo`,
            meetingUrl: booking.meetingUrl,
          });
          break;
        }
      } else if (minsLeft >= 1 && minsLeft <= 15) {
        const warnKey = `15m:${booking.id}:${booking.bookingDate}:${booking.startTime}`;
        if (!firedRemindersRef.current.has(warnKey)) {
          firedRemindersRef.current.add(warnKey);
          saveFiredReminderKeys(firedRemindersRef.current);

          sendBrowserNotification(
            `Upcoming Slot in ${minsLeft} min`,
            `${booking.title} (${booking.startTime} - ${booking.endTime} Asia/Colombo)`
          );
          playReminderChime();
          setActiveReminderAlert({
            id: warnKey,
            badge: `Starts in ${minsLeft}m`,
            variant: 'warning',
            title: booking.title,
            timeWindow: `${formatTime12h(booking.startTime)} – ${formatTime12h(booking.endTime)} Asia/Colombo`,
            meetingUrl: booking.meetingUrl,
          });
          break;
        }
      }
    }
  }, []);

  useEffect(() => {
    evaluateReminders();
    const intervalId = window.setInterval(evaluateReminders, 10000);
    return () => window.clearInterval(intervalId);
  }, [todayAllBookings, evaluateReminders]);

  const handleRequestNotificationPermission = async () => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return;
    }
    try {
      const result = await Notification.requestPermission();
      setNotificationPermission(result);
    } catch {
      setNotificationPermission(Notification.permission);
    }
  };

  const handleTestAlert = () => {
    const nextBooking = todayReminders[0];
    if (nextBooking) {
      const startMin = toMinutes(nextBooking.startTime);
      const minsLeft = Math.max(0, startMin - currentColomboClock.minutesSinceMidnight);
      const isLive = minsLeft === 0;
      const notifTitle = isLive
        ? `Starting Now: ${nextBooking.title}`
        : `Upcoming Slot in ${minsLeft} min`;
      const notifBody = `${nextBooking.title} (${nextBooking.startTime} - ${nextBooking.endTime} Asia/Colombo)`;

      sendBrowserNotification(notifTitle, notifBody);
      playReminderChime();
      setActiveReminderAlert({
        id: `test-${Date.now()}`,
        badge: isLive ? 'Starting Now' : `Starts in ${minsLeft}m`,
        variant: isLive ? 'live' : 'warning',
        title: nextBooking.title,
        timeWindow: `${formatTime12h(nextBooking.startTime)} – ${formatTime12h(nextBooking.endTime)} Asia/Colombo`,
        meetingUrl: nextBooking.meetingUrl,
      });
    } else {
      sendBrowserNotification(
        'Upcoming Slot in 10 min',
        'Sample Technical Interview (Asia/Colombo)'
      );
      playReminderChime();
      setActiveReminderAlert({
        id: `test-${Date.now()}`,
        badge: 'Starts in 10m (Test)',
        variant: 'warning',
        title: 'Sample Technical Interview',
        timeWindow: `${currentColomboClock.time12} • Asia/Colombo`,
        meetingUrl: null,
      });
    }
  };

  const loadDateBookings = useCallback(
    async (dateIso: string) => {
      const data = await fetchBookingsByDate(dateIso);
      setBookingsByDate((prev) => ({
        ...prev,
        [dateIso]: data,
      }));
      if (dateIso === selectedDate) {
        setBookings(data);
      }
    },
    [selectedDate]
  );

  const loadMonthBookings = useCallback(async (year: number, month1Based: number) => {
    const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
    const dates: string[] = [];
    for (let day = 1; day <= daysInMonth; day++) {
      dates.push(
        `${year}-${String(month1Based).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      );
    }

    const updates: Record<string, Booking[]> = {};
    const batchSize = 8;
    for (let i = 0; i < dates.length; i += batchSize) {
      const batch = dates.slice(i, i + batchSize);
      const results = await Promise.all(
        batch.map(async (d) => {
          try {
            const list = await fetchBookingsByDate(d);
            return [d, list] as const;
          } catch {
            return null;
          }
        })
      );
      for (const entry of results) {
        if (entry) {
          updates[entry[0]] = entry[1];
        }
      }
    }

    if (Object.keys(updates).length > 0) {
      setBookingsByDate((prev) => ({ ...prev, ...updates }));
    }
  }, []);

  const handleToggleComplete = async (booking: Booking) => {
    try {
      const updated = await toggleBookingCompletion(booking.id);
      setBookingsByDate((prev) => {
        const list = prev[booking.bookingDate] ?? [];
        return {
          ...prev,
          [booking.bookingDate]: list.map((b) => (b.id === updated.id ? updated : b)),
        };
      });
      if (booking.bookingDate === selectedDate) {
        setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to update booking completion.'
      );
    }
  };

  const handleBookingCreated = (created: Booking) => {
    if (created.bookingDate !== selectedDate) {
      setSelectedDate(created.bookingDate);
    } else {
      void loadScheduleData(selectedDate);
    }
    if (created.bookingDate === todayIso && selectedDate !== todayIso) {
      void loadDateBookings(todayIso);
    }
  };

  const handleDeleteBooking = async (id: number) => {
    try {
      await deleteBooking(id);
      await loadScheduleData(selectedDate);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to cancel booking.'
      );
    }
  };

  const handleFocusForm = () => {
    setActiveNav('book');
    window.setTimeout(() => {
      bookingFormRef.current?.focusTitle();
    }, 40);
  };

  const handleSidebarNav = (nav: SidebarNavId) => {
    setActiveNav(nav);
    if (nav === 'overview') {
      setTypeFilter('ALL');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nav === 'book') {
      window.setTimeout(() => {
        bookingFormRef.current?.focusTitle();
      }, 60);
    } else if (nav === 'interviews') {
      setTypeFilter('INTERVIEW');
      window.setTimeout(() => {
        document
          .getElementById('schedule-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (nav === 'meetings') {
      setTypeFilter('MEETING');
      window.setTimeout(() => {
        document
          .getElementById('schedule-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (nav === 'calendar') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else if (nav === 'workspace') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleOpenWorkspaceFromCard = (booking: Booking) => {
    setWorkspaceBookingId(booking.id);
    setActiveNav('workspace');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleWorkspaceArtifactsUpdated = (updated: Booking) => {
    setBookingsByDate((prev) => {
      const list = prev[updated.bookingDate];
      if (!list) return prev;
      return {
        ...prev,
        [updated.bookingDate]: list.map((b) => (b.id === updated.id ? updated : b)),
      };
    });
    if (updated.bookingDate === selectedDate) {
      setBookings((prev) => prev.map((b) => (b.id === updated.id ? updated : b)));
    }
  };

  const handleOpenInOverview = (dateIso: string, focusForm = false) => {
    setSelectedDate(dateIso);
    setTypeFilter('ALL');
    setActiveNav(focusForm ? 'book' : 'overview');
    if (focusForm) {
      window.setTimeout(() => {
        bookingFormRef.current?.focusTitle();
      }, 80);
    } else {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const interviewCount = bookings.filter((b) => b.type === 'INTERVIEW').length;
  const meetingCount = bookings.filter((b) => b.type === 'MEETING').length;
  const activeHoliday = getHolidayByDate(selectedDate);

  const isSelectedPast = selectedDate < todayIso;
  const isSelectedToday = selectedDate === todayIso;
  const earliestSearchMin = getEarliestSearchMinutesForDate(selectedDate, now);

  let effectiveNextSlot: TimeSlot | null = null;
  if (!isSelectedPast && earliestSearchMin !== null) {
    if (nextFreeSlot && toMinutes(nextFreeSlot.startTime) >= earliestSearchMin) {
      effectiveNextSlot = nextFreeSlot;
    } else {
      effectiveNextSlot = findLocalNextFreeSlot(bookings, selectedDate, 30, now);
    }
  }

  let nextWindowDisplay: string;
  let nextWindowSubtext: string;
  if (isSelectedPast) {
    nextWindowDisplay = 'Past date';
    nextWindowSubtext = 'View-only history';
  } else if (loadingNextFree) {
    nextWindowDisplay = 'Checking...';
    nextWindowSubtext = '30m window (08:00–18:00)';
  } else if (effectiveNextSlot) {
    nextWindowDisplay = `${effectiveNextSlot.startTime} – ${effectiveNextSlot.endTime}`;
    nextWindowSubtext = 'Click to fill 30m slot';
  } else if (isSelectedToday) {
    nextWindowDisplay = 'No slots left today';
    nextWindowSubtext = 'Workday ends 18:00';
  } else {
    nextWindowDisplay = 'Fully Booked';
    nextWindowSubtext = 'Workday ends 18:00';
  }

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900">
      <ReminderPopupCard
        alert={activeReminderAlert}
        onDismiss={() => setActiveReminderAlert(null)}
      />

      <Sidebar
        activeNav={activeNav}
        onSelectNav={handleSidebarNav}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="lg:pl-60">
        <TopBar
          now={now}
          reminders={todayReminders}
          permission={notificationPermission}
          onRequestPermission={handleRequestNotificationPermission}
          onTestAlert={handleTestAlert}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
          {activeNav === 'workspace' ? (
            <WorkspaceView
              initialBookingId={workspaceBookingId}
              onBookingArtifactsUpdated={handleWorkspaceArtifactsUpdated}
            />
          ) : activeNav === 'calendar' ? (
            <CalendarView
              selectedDate={selectedDate}
              todayIso={todayIso}
              bookingsByDate={bookingsByDate}
              onLoadDateBookings={loadDateBookings}
              onLoadMonthBookings={loadMonthBookings}
              onToggleComplete={handleToggleComplete}
              onOpenInOverview={handleOpenInOverview}
            />
          ) : (
            <>
              {/* 4 Compact White KPI Cards */}
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Total Slots Today
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Calendar className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                    {bookings.length}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {selectedDate === todayIso ? 'Scheduled today' : `On ${selectedDate}`}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Interviews
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-violet-50 text-violet-600">
                      <UserCheck className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                    {interviewCount}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">Candidate rounds</p>
                </div>

                <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Meetings
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-sky-50 text-sky-600">
                      <Users className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-2 text-2xl font-bold tabular-nums text-slate-900">
                    {meetingCount}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">Team syncs &amp; debriefs</p>
                </div>

                <div
                  role={effectiveNextSlot ? 'button' : undefined}
                  tabIndex={effectiveNextSlot ? 0 : undefined}
                  onClick={() => {
                    if (effectiveNextSlot) {
                      bookingFormRef.current?.applySlot(effectiveNextSlot);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (effectiveNextSlot && (e.key === 'Enter' || e.key === ' ')) {
                      e.preventDefault();
                      bookingFormRef.current?.applySlot(effectiveNextSlot);
                    }
                  }}
                  className={`rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs transition ${
                    effectiveNextSlot
                      ? 'cursor-pointer hover:border-blue-400 hover:bg-blue-50/30'
                      : ''
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-500">
                      Next Free Window
                    </span>
                    <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                      <Clock className="h-4 w-4" />
                    </div>
                  </div>
                  <div className="mt-2 text-xl font-bold tabular-nums tracking-tight text-slate-900">
                    {nextWindowDisplay}
                  </div>
                  <p className="mt-0.5 text-xs text-slate-400">
                    {nextWindowSubtext}
                  </p>
                </div>
              </div>

              {/* Subtle Holiday Notice on Overview */}
              {activeHoliday && (
                <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900 sm:flex-row sm:items-center sm:justify-between">
                  <div className="flex items-center gap-2.5">
                    {activeHoliday.type === 'POYA' ? (
                      <Moon className="h-4 w-4 shrink-0 text-amber-600" />
                    ) : (
                      <Info className="h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <span>
                      <span className="font-semibold">Holiday Notice:</span>{' '}
                      {activeHoliday.name} ({activeHoliday.date})
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleSidebarNav('calendar')}
                    className="self-start text-xs font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950 sm:self-auto"
                  >
                    Open Calendar
                  </button>
                </div>
              )}

              {/* 2-Column Schedule & Booking Workspace */}
              <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7 xl:col-span-8">
                  <SchedulePanel
                    selectedDate={selectedDate}
                    onDateChange={setSelectedDate}
                    bookings={bookings}
                    loading={loading}
                    error={error}
                    onRetry={() => void loadScheduleData(selectedDate)}
                    onDelete={handleDeleteBooking}
                    onOpenWorkspace={handleOpenWorkspaceFromCard}
                    typeFilter={typeFilter}
                    onTypeFilterChange={(nextFilter) => {
                      setTypeFilter(nextFilter);
                      if (nextFilter === 'INTERVIEW') setActiveNav('interviews');
                      else if (nextFilter === 'MEETING') setActiveNav('meetings');
                      else setActiveNav('overview');
                    }}
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    onFocusForm={handleFocusForm}
                    now={now}
                  />
                </div>

                <div className="lg:col-span-5 xl:col-span-4">
                  <BookingForm
                    ref={bookingFormRef}
                    selectedDate={selectedDate}
                    now={now}
                    onBookingCreated={handleBookingCreated}
                  />
                </div>
              </div>
            </>
          )}
        </main>
      </div>
    </div>
  );
}

export default App;
