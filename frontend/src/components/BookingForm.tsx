import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Link2,
  Loader2,
  PlusCircle,
  Sparkles,
  User,
} from 'lucide-react';
import { BookingApiError, createBooking, fetchBookingsByDate, fetchNextAvailableSlot } from '../api/bookingsApi';
import { Booking, BookingType, MeetingPlatform, TimeSlot } from '../types/booking';
import {
  addMinutesToHHmm,
  detectPlatformFromUrl,
  findLocalNextFreeSlot,
  formatTime12h,
  getColomboClockParts,
  getDefaultStartAndEndForDate,
  getEarliestSearchMinutesForDate,
  isValidHttpUrl,
  toMinutes,
} from '../utils/colomboTime';
import { ErrorToast } from './ErrorToast';

export interface BookingFormHandle {
  focusTitle: () => void;
  applySlot: (slot: TimeSlot) => void;
}

interface BookingFormProps {
  selectedDate: string;
  now?: Date;
  onBookingCreated: (booking: Booking) => void;
}

type PlatformOption = '' | MeetingPlatform;

interface FieldErrors {
  title?: string;
  bookingDate?: string;
  startTime?: string;
  endTime?: string;
  meetingUrl?: string;
}

const INVALID_TIME_RANGE_MSG = 'End time must be strictly after start time.';
const PAST_DATE_MSG =
  'Cannot book a slot in the past. Please select today or a future date in Asia/Colombo.';
const PAST_TIME_TODAY_MSG =
  'Cannot book a past time today. Please select a time after current Asia/Colombo time.';

export const BookingForm = forwardRef<BookingFormHandle, BookingFormProps>(
  function BookingForm({ selectedDate, now, onBookingCreated }, ref) {
    const titleInputRef = useRef<HTMLInputElement>(null);
    const formContainerRef = useRef<HTMLElement>(null);

    const initialTimes = getDefaultStartAndEndForDate(selectedDate, now);
    const [title, setTitle] = useState('');
    const [type, setType] = useState<BookingType>('INTERVIEW');
    const [bookingDate, setBookingDate] = useState(selectedDate);
    const [startTime, setStartTime] = useState(initialTimes.startTime);
    const [endTime, setEndTime] = useState(initialTimes.endTime);
    const [endTimeEditedManually, setEndTimeEditedManually] = useState(false);

    const [showOptional, setShowOptional] = useState(true);
    const [meetingPlatform, setMeetingPlatform] = useState<PlatformOption>('');
    const [meetingUrl, setMeetingUrl] = useState('');
    const [attendeeName, setAttendeeName] = useState('');
    const [notes, setNotes] = useState('');

    const [fieldErrors, setFieldErrors] = useState<FieldErrors>({});
    const [serverError, setServerError] = useState<string | null>(null);
    const [suggestedSlots, setSuggestedSlots] = useState<TimeSlot[]>([]);
    const [nextSlotNotice, setNextSlotNotice] = useState<string | null>(null);
    const [successBanner, setSuccessBanner] = useState<string | null>(null);

    const [findingNextSlot, setFindingNextSlot] = useState(false);
    const [submitting, setSubmitting] = useState(false);

    const [toastState, setToastState] = useState<{
      open: boolean;
      fading: boolean;
      title: string;
      subtitle: string;
    }>({
      open: false,
      fading: false,
      title: '',
      subtitle: '',
    });
    const fadeTimerRef = useRef<number | null>(null);
    const closeTimerRef = useRef<number | null>(null);

    const clearToastTimers = () => {
      if (fadeTimerRef.current !== null) {
        window.clearTimeout(fadeTimerRef.current);
        fadeTimerRef.current = null;
      }
      if (closeTimerRef.current !== null) {
        window.clearTimeout(closeTimerRef.current);
        closeTimerRef.current = null;
      }
    };

    const dismissToast = () => {
      clearToastTimers();
      setToastState((prev) => ({ ...prev, fading: true }));
      closeTimerRef.current = window.setTimeout(() => {
        setToastState((prev) => ({ ...prev, open: false, fading: false }));
      }, 300);
    };

    const triggerToast = (toastTitle: string, toastSubtitle: string) => {
      clearToastTimers();
      setToastState({
        open: true,
        fading: false,
        title: toastTitle,
        subtitle: toastSubtitle,
      });
      fadeTimerRef.current = window.setTimeout(() => {
        setToastState((prev) => ({ ...prev, fading: true }));
        closeTimerRef.current = window.setTimeout(() => {
          setToastState((prev) => ({ ...prev, open: false, fading: false }));
        }, 300);
      }, 3700);
    };

    useEffect(() => {
      return () => clearToastTimers();
    }, []);

    useImperativeHandle(ref, () => ({
      focusTitle: () => {
        formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => {
          titleInputRef.current?.focus();
        }, 180);
      },
      applySlot: (slot: TimeSlot) => {
        applySuggestedSlot(slot);
        formContainerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        window.setTimeout(() => {
          titleInputRef.current?.focus();
        }, 180);
      },
    }));

    // Keep form date synced when user navigates the schedule date
    useEffect(() => {
      setBookingDate(selectedDate);
      setServerError(null);
      setSuggestedSlots([]);
      setNextSlotNotice(null);
      const clock = getColomboClockParts(new Date());
      const todayIso = clock.dateIso;
      if (selectedDate === todayIso && startTime < clock.timeHHmm) {
        const smart = getDefaultStartAndEndForDate(selectedDate);
        setStartTime(smart.startTime);
        setEndTime(smart.endTime);
        setEndTimeEditedManually(false);
      }
      setFieldErrors((prev) => ({
        ...prev,
        bookingDate: selectedDate && selectedDate < todayIso ? PAST_DATE_MSG : undefined,
        startTime: undefined,
      }));
    }, [selectedDate]);

    const clock = getColomboClockParts(now ?? new Date());
    const todayColomboISO = clock.dateIso;
    const nowColomboHHmm = clock.timeHHmm;
    const isPastDate = Boolean(bookingDate && bookingDate < todayColomboISO);
    const isPastTimeToday = Boolean(
      bookingDate &&
        bookingDate === todayColomboISO &&
        startTime &&
        startTime < nowColomboHHmm
    );
    const isTimeRangeInvalid = Boolean(
      startTime && endTime && toMinutes(endTime) <= toMinutes(startTime)
    );

    const handleStartTimeChange = (value: string) => {
      setStartTime(value);
      setServerError(null);
      setSuggestedSlots([]);
      setNextSlotNotice(null);

      let nextEndTime = endTime;
      if (
        value &&
        !endTimeEditedManually &&
        (!endTime || toMinutes(endTime) <= toMinutes(value))
      ) {
        const smartEnd = addMinutesToHHmm(value, 30);
        if (smartEnd && toMinutes(smartEnd) > toMinutes(value)) {
          nextEndTime = smartEnd;
          setEndTime(smartEnd);
        }
      }

      const pastToday = Boolean(
        bookingDate === todayColomboISO && value && value < nowColomboHHmm
      );
      const rangeInvalid = Boolean(
        value && nextEndTime && toMinutes(nextEndTime) <= toMinutes(value)
      );
      setFieldErrors((prev) => ({
        ...prev,
        startTime: pastToday ? PAST_TIME_TODAY_MSG : undefined,
        endTime: rangeInvalid ? INVALID_TIME_RANGE_MSG : undefined,
      }));
    };

    const handleEndTimeChange = (value: string) => {
      setEndTime(value);
      setEndTimeEditedManually(Boolean(value));
      setServerError(null);
      setSuggestedSlots([]);
      setNextSlotNotice(null);

      const rangeInvalid = Boolean(
        startTime && value && toMinutes(value) <= toMinutes(startTime)
      );
      setFieldErrors((prev) => ({
        ...prev,
        endTime: rangeInvalid ? INVALID_TIME_RANGE_MSG : undefined,
      }));
    };

    const handleMeetingUrlChange = (value: string) => {
      setMeetingUrl(value);
      setFieldErrors((prev) => ({ ...prev, meetingUrl: undefined }));
      const detected = detectPlatformFromUrl(value);
      if (detected) {
        setMeetingPlatform(detected);
      }
    };

    const handleFindNextSlot = async () => {
      setFindingNextSlot(true);
      setNextSlotNotice(null);
      setServerError(null);
      setSuggestedSlots([]);
      try {
        if (bookingDate < todayColomboISO) {
          setNextSlotNotice('Past dates cannot be searched for new bookings.');
          return;
        }
        const earliestMin = getEarliestSearchMinutesForDate(bookingDate, now ?? new Date());
        if (earliestMin === null) {
          setNextSlotNotice('No slots left today before workday ends at 18:00.');
          return;
        }

        let slot = await fetchNextAvailableSlot(bookingDate, 30);
        if (slot && toMinutes(slot.startTime) < earliestMin) {
          const dayList = await fetchBookingsByDate(bookingDate);
          slot = findLocalNextFreeSlot(dayList, bookingDate, 30, now ?? new Date());
        }

        if (slot) {
          setStartTime(slot.startTime);
          setEndTime(slot.endTime);
          setEndTimeEditedManually(false);
          setFieldErrors((prev) => ({ ...prev, startTime: undefined, endTime: undefined }));
          setNextSlotNotice(
            `Filled earliest free 30m slot: ${formatTime12h(slot.startTime)} – ${formatTime12h(slot.endTime)}`
          );
        } else {
          setNextSlotNotice(
            bookingDate === todayColomboISO
              ? 'No free 30-minute slots left today before 18:00.'
              : 'No 30-minute slots are free between 08:00 and 18:00 on this date.'
          );
        }
      } catch (err) {
        setServerError(
          err instanceof Error ? err.message : 'Unable to check next available slot.'
        );
      } finally {
        setFindingNextSlot(false);
      }
    };

    const applySuggestedSlot = (slot: TimeSlot) => {
      setStartTime(slot.startTime);
      setEndTime(slot.endTime);
      setEndTimeEditedManually(false);
      setServerError(null);
      setSuggestedSlots([]);
      setFieldErrors((prev) => ({ ...prev, startTime: undefined, endTime: undefined }));
      setNextSlotNotice(
        `Applied suggested slot: ${formatTime12h(slot.startTime)} – ${formatTime12h(slot.endTime)}`
      );
    };

    const validateClient = (): FieldErrors => {
      const errors: FieldErrors = {};
      if (!title.trim()) {
        errors.title = 'Title is required.';
      } else if (title.trim().length > 150) {
        errors.title = 'Title must not exceed 150 characters.';
      }

      if (!bookingDate) {
        errors.bookingDate = 'Date is required.';
      } else if (bookingDate < todayColomboISO) {
        errors.bookingDate = PAST_DATE_MSG;
      }

      if (!startTime) {
        errors.startTime = 'Start time is required.';
      } else if (bookingDate === todayColomboISO && startTime < nowColomboHHmm) {
        errors.startTime = PAST_TIME_TODAY_MSG;
      }

      if (!endTime) {
        errors.endTime = 'End time is required.';
      } else if (startTime && toMinutes(endTime) <= toMinutes(startTime)) {
        errors.endTime = INVALID_TIME_RANGE_MSG;
      }

      if (meetingUrl.trim() && !isValidHttpUrl(meetingUrl)) {
        errors.meetingUrl = 'Meeting URL must start with http:// or https://.';
      }

      setFieldErrors(errors);
      return errors;
    };

    const handleSubmit = async (e: React.FormEvent) => {
      e.preventDefault();
      setServerError(null);
      setSuggestedSlots([]);
      setSuccessBanner(null);
      setNextSlotNotice(null);

      const errors = validateClient();
      if (Object.keys(errors).length > 0) {
        setServerError(Object.values(errors).join(' '));
        if (errors.startTime === PAST_TIME_TODAY_MSG) {
          triggerToast(
            'Time slot cannot be taken',
            'Selected start time has already passed today.'
          );
        } else {
          const firstError = Object.values(errors)[0] ?? 'Please fix the highlighted fields.';
          triggerToast('Slot cannot be booked', firstError);
        }
        return;
      }

      setSubmitting(true);
      try {
        const created = await createBooking({
          title: title.trim(),
          type,
          bookingDate,
          startTime,
          endTime,
          meetingPlatform: meetingPlatform || null,
          meetingUrl: meetingUrl.trim() || null,
          attendeeName: attendeeName.trim() || null,
          notes: notes.trim() || null,
        });

        onBookingCreated(created);
        setTitle('');
        setMeetingPlatform('');
        setMeetingUrl('');
        setAttendeeName('');
        setNotes('');
        setEndTimeEditedManually(false);
        setFieldErrors({});
        setSuccessBanner(
          `Booked "${created.title}" (${formatTime12h(created.startTime)} – ${formatTime12h(created.endTime)}).`
        );
        window.setTimeout(() => setSuccessBanner(null), 5000);
      } catch (err) {
        if (err instanceof BookingApiError) {
          setServerError(err.payload.message || err.message);
          if (err.status === 409) {
            triggerToast(
              'Time slot cannot be taken',
              'Selected time overlaps with an existing booking.'
            );
            if (err.payload.suggestedSlots) {
              const filteredSuggestions =
                bookingDate === todayColomboISO
                  ? err.payload.suggestedSlots.filter(
                      (s) => s.startTime >= nowColomboHHmm
                    )
                  : err.payload.suggestedSlots;
              setSuggestedSlots(filteredSuggestions);
            }
          } else {
            triggerToast(
              'Slot cannot be booked',
              err.payload.message || err.message
            );
          }
          if (err.payload.fieldErrors) {
            setFieldErrors((prev) => ({ ...prev, ...err.payload.fieldErrors }));
          }
        } else {
          const fallbackMsg =
            err instanceof Error ? err.message : 'Unexpected error while saving booking.';
          setServerError(fallbackMsg);
          triggerToast('Slot cannot be booked', fallbackMsg);
        }
      } finally {
        setSubmitting(false);
      }
    };

    const dateErrorMsg =
      fieldErrors.bookingDate ?? (isPastDate ? PAST_DATE_MSG : undefined);
    const hasDateError = Boolean(dateErrorMsg);
    const startTimeErrorMsg =
      fieldErrors.startTime ?? (isPastTimeToday ? PAST_TIME_TODAY_MSG : undefined);
    const hasStartTimeError = Boolean(startTimeErrorMsg);
    const endTimeErrorMsg =
      fieldErrors.endTime ?? (isTimeRangeInvalid ? INVALID_TIME_RANGE_MSG : undefined);
    const hasEndTimeError = Boolean(endTimeErrorMsg);
    const timeWindowMessages = [startTimeErrorMsg, endTimeErrorMsg].filter(
      (msg, idx, arr): msg is string => Boolean(msg) && arr.indexOf(msg) === idx
    );

    return (
      <>
        <ErrorToast
          open={toastState.open}
          fading={toastState.fading}
          title={toastState.title}
          subtitle={toastState.subtitle}
          onDismiss={dismissToast}
        />
        <aside
          id="booking-form-section"
          ref={formContainerRef}
          className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs lg:sticky lg:top-24"
        >
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900">Book a New Slot</h2>
          <p className="mt-0.5 text-xs text-slate-500">
            All times enforced in <span className="font-semibold text-slate-700">Asia/Colombo</span> with atomic conflict checks.
          </p>
        </div>

        {/* Success Banner */}
        {successBanner && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-xs font-medium text-emerald-800">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
            <span>{successBanner}</span>
          </div>
        )}

        {/* Validation / Server Error / 409 Conflict Banner */}
        {serverError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs text-rose-900"
          >
            <div className="flex items-start gap-2">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="space-y-2">
                <p className="font-semibold leading-relaxed">{serverError}</p>
                {suggestedSlots.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-rose-700">
                      Next available slots on {bookingDate}:
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {suggestedSlots.map((slot) => (
                        <button
                          key={`${slot.startTime}-${slot.endTime}`}
                          type="button"
                          onClick={() => applySuggestedSlot(slot)}
                          className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-700 shadow-2xs transition hover:border-blue-500 hover:bg-blue-50 hover:text-blue-700"
                        >
                          Use {slot.startTime} – {slot.endTime}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
          {/* Title */}
          <div>
            <label htmlFor="booking-title" className="block text-xs font-semibold text-slate-700">
              Title <span className="text-rose-500">*</span>
            </label>
            <input
              ref={titleInputRef}
              id="booking-title"
              type="text"
              maxLength={150}
              value={title}
              onChange={(e) => {
                setTitle(e.target.value);
                setFieldErrors((prev) => ({ ...prev, title: undefined }));
              }}
              placeholder="e.g., Senior Java Backend Interview"
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                fieldErrors.title
                  ? 'border-red-500 bg-red-50/40 ring-1 ring-red-500 focus:border-red-500 focus:ring-red-500/30'
                  : 'border-slate-200 bg-white focus:border-blue-600 focus:ring-blue-600/20'
              }`}
            />
            {fieldErrors.title && (
              <p className="mt-1 flex items-center gap-1 text-xs text-red-600">
                <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                <span>{fieldErrors.title}</span>
              </p>
            )}
          </div>

          {/* Type Segmented Toggle */}
          <div>
            <span className="block text-xs font-semibold text-slate-700">
              Booking Type <span className="text-rose-500">*</span>
            </span>
            <div className="mt-1 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
              {(['INTERVIEW', 'MEETING'] as const).map((option) => {
                const active = type === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setType(option)}
                    className={`rounded-lg py-2 text-xs font-semibold transition ${
                      active
                        ? 'bg-blue-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {option === 'INTERVIEW' ? 'Interview' : 'Meeting'}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date */}
          <div>
            <label htmlFor="booking-date" className="block text-xs font-semibold text-slate-700">
              Date (Asia/Colombo) <span className="text-rose-500">*</span>
            </label>
            <input
              id="booking-date"
              type="date"
              min={todayColomboISO}
              value={bookingDate}
              aria-invalid={hasDateError}
              onChange={(e) => {
                const value = e.target.value;
                setBookingDate(value);
                setServerError(null);
                setSuggestedSlots([]);
                setFieldErrors((prev) => ({
                  ...prev,
                  bookingDate:
                    value && value < todayColomboISO ? PAST_DATE_MSG : undefined,
                  startTime:
                    value === todayColomboISO && startTime && startTime < nowColomboHHmm
                      ? PAST_TIME_TODAY_MSG
                      : undefined,
                }));
              }}
              className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm text-slate-900 focus:outline-none focus:ring-2 ${
                hasDateError
                  ? 'border-red-500 ring-1 ring-red-500 bg-red-50/40 focus:border-red-500 focus:ring-red-500/30'
                  : 'border-slate-200 bg-white focus:border-blue-600 focus:ring-blue-600/20'
              }`}
            />
            {dateErrorMsg && (
              <p className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-600">
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{dateErrorMsg}</span>
              </p>
            )}
          </div>

          {/* Find Next Free Slot Helper + Time Inputs */}
          <div>
            <div
              className={`space-y-2 rounded-xl border p-3 ${
                hasEndTimeError || hasStartTimeError
                  ? 'border-red-200 bg-red-50/20'
                  : 'border-slate-200/80 bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">Time Window</span>
                <button
                  type="button"
                  disabled={findingNextSlot || !bookingDate}
                  onClick={handleFindNextSlot}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-50"
                >
                  {findingNextSlot ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" />
                  )}
                  <span>Find Next Free Slot</span>
                </button>
              </div>

              {nextSlotNotice && (
                <p className="rounded-lg bg-blue-50 px-2.5 py-1.5 text-[11px] font-medium text-blue-800">
                  {nextSlotNotice}
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="booking-start" className="block text-xs font-medium text-slate-600">
                    Start Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="booking-start"
                    type="time"
                    value={startTime}
                    aria-invalid={hasStartTimeError}
                    onChange={(e) => handleStartTimeChange(e.target.value)}
                    className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${
                      hasStartTimeError
                        ? 'border-red-500 ring-1 ring-red-500 bg-red-50/40 focus:border-red-500 focus:ring-red-500/30'
                        : 'border-slate-200 bg-white focus:border-blue-600 focus:ring-blue-600/20'
                    }`}
                  />
                </div>

                <div>
                  <label htmlFor="booking-end" className="block text-xs font-medium text-slate-600">
                    End Time <span className="text-rose-500">*</span>
                  </label>
                  <input
                    id="booking-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => handleEndTimeChange(e.target.value)}
                    aria-invalid={hasEndTimeError}
                    className={`mt-1 w-full rounded-xl border px-3 py-2 text-sm tabular-nums text-slate-900 focus:outline-none focus:ring-2 ${
                      hasEndTimeError
                        ? 'border-red-500 ring-1 ring-red-500 bg-red-50/40 focus:border-red-500 focus:ring-red-500/30'
                        : 'border-slate-200 bg-white focus:border-blue-600 focus:ring-blue-600/20'
                    }`}
                  />
                </div>
              </div>
            </div>

            {timeWindowMessages.map((msg) => (
              <p
                key={msg}
                role="status"
                className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-600"
              >
                <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                <span>{msg}</span>
              </p>
            ))}
          </div>

          {/* Optional Section Toggle */}
          <div className="rounded-xl border border-slate-200/80">
            <button
              type="button"
              onClick={() => setShowOptional((v) => !v)}
              className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              <span>Video Link, Attendee &amp; Notes (Optional)</span>
              {showOptional ? (
                <ChevronUp className="h-4 w-4 text-slate-400" />
              ) : (
                <ChevronDown className="h-4 w-4 text-slate-400" />
              )}
            </button>

            {showOptional && (
              <div className="space-y-3 border-t border-slate-100 p-3.5">
                <div>
                  <label htmlFor="booking-platform" className="block text-xs font-medium text-slate-600">
                    Platform
                  </label>
                  <select
                    id="booking-platform"
                    value={meetingPlatform}
                    onChange={(e) => setMeetingPlatform(e.target.value as PlatformOption)}
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-800 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">None / Select platform</option>
                    <option value="IN_PERSON">In-Person</option>
                    <option value="ZOOM">Zoom</option>
                    <option value="GOOGLE_MEET">Google Meet</option>
                    <option value="MS_TEAMS">Microsoft Teams</option>
                    <option value="OTHER">Other</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="booking-url" className="block text-xs font-medium text-slate-600">
                    Meeting URL
                  </label>
                  <div className="relative mt-1">
                    <Link2 className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="booking-url"
                      type="url"
                      value={meetingUrl}
                      onChange={(e) => handleMeetingUrlChange(e.target.value)}
                      placeholder="https://zoom.us/j/... or meet.google.com/..."
                      className={`w-full rounded-xl border py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 ${
                        fieldErrors.meetingUrl
                          ? 'border-red-500 bg-red-50/40 ring-1 ring-red-500 focus:border-red-500 focus:ring-red-500/30'
                          : 'border-slate-200 bg-white focus:border-blue-600 focus:ring-blue-600/20'
                      }`}
                    />
                  </div>
                  {fieldErrors.meetingUrl && (
                    <p className="mt-1 flex items-center gap-1 text-xs text-red-600">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                      <span>{fieldErrors.meetingUrl}</span>
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="booking-attendee" className="block text-xs font-medium text-slate-600">
                    Attendee / Candidate Name
                  </label>
                  <div className="relative mt-1">
                    <User className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                    <input
                      id="booking-attendee"
                      type="text"
                      maxLength={100}
                      value={attendeeName}
                      onChange={(e) => setAttendeeName(e.target.value)}
                      placeholder="e.g., Kavinda Perera"
                      className="w-full rounded-xl border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="booking-notes" className="block text-xs font-medium text-slate-600">
                    Notes
                  </label>
                  <textarea
                    id="booking-notes"
                    rows={2}
                    maxLength={500}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Panelists, agenda, or role details..."
                    className="mt-1 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Cobalt Blue Submit Button */}
          <button
            type="submit"
            disabled={submitting}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Reserving Slot...</span>
              </>
            ) : (
              <>
                <PlusCircle className="h-4 w-4" />
                <span>Book Slot</span>
              </>
            )}
          </button>
        </form>
      </aside>
      </>
    );
  }
);
