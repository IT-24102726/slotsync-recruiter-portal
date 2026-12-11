import { Booking, MeetingPlatform, TimeSlot } from '../types/booking';

export const COLOMBO_TZ = 'Asia/Colombo';

/**
 * Returns today's YYYY-MM-DD strictly in Asia/Colombo without UTC midnight shifting.
 */
export function getColomboTodayIso(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: COLOMBO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now);
}

/**
 * Returns current clock parts in Asia/Colombo for live indicators & header clock.
 */
export function getColomboClockParts(now: Date = new Date()): {
  dateIso: string;
  time24: string;
  timeHHmm: string;
  time12: string;
  displayDate: string;
  minutesSinceMidnight: number;
} {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: COLOMBO_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).formatToParts(now);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '00';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hourNum = Number(get('hour')) % 24;
  const minuteNum = Number(get('minute'));
  const secondStr = get('second');

  const dateIso = `${year}-${month}-${day}`;
  const timeHHmm = `${String(hourNum).padStart(2, '0')}:${String(minuteNum).padStart(2, '0')}`;
  const time24 = `${timeHHmm}:${secondStr}`;

  const time12 = new Intl.DateTimeFormat('en-US', {
    timeZone: COLOMBO_TZ,
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(now);

  const displayDate = new Intl.DateTimeFormat('en-US', {
    timeZone: COLOMBO_TZ,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(now);

  return {
    dateIso,
    time24,
    timeHHmm,
    time12,
    displayDate,
    minutesSinceMidnight: hourNum * 60 + minuteNum,
  };
}

/**
 * Computes the earliest searchable minute-of-day within working hours (08:00-18:00 Asia/Colombo).
 * Returns null for past dates or when no time remains in working hours today.
 */
export function getEarliestSearchMinutesForDate(
  dateIso: string,
  now: Date = new Date()
): number | null {
  const clock = getColomboClockParts(now);
  if (!dateIso || dateIso < clock.dateIso) {
    return null;
  }
  if (dateIso > clock.dateIso) {
    return 8 * 60;
  }
  const roundedUp = Math.ceil(clock.minutesSinceMidnight / 15) * 15;
  const startMin = Math.max(8 * 60, roundedUp);
  return startMin < 18 * 60 ? startMin : null;
}

/**
 * Finds the earliest free slot within working hours (08:00-18:00 Asia/Colombo),
 * respecting the current Asia/Colombo time floor when dateIso is today.
 */
export function findLocalNextFreeSlot(
  dayBookings: Booking[],
  dateIso: string,
  durationMinutes = 30,
  now: Date = new Date()
): TimeSlot | null {
  const earliestMin = getEarliestSearchMinutesForDate(dateIso, now);
  if (earliestMin === null) return null;

  const workEndMin = 18 * 60;
  let cursor = earliestMin;
  while (cursor + durationMinutes <= workEndMin) {
    const candidateEnd = cursor + durationMinutes;
    let conflictEnd = -1;
    for (const b of dayBookings) {
      const bStart = toMinutes(b.startTime);
      const bEnd = toMinutes(b.endTime);
      if (bStart < candidateEnd && bEnd > cursor) {
        conflictEnd = Math.max(conflictEnd, bEnd);
      }
    }
    if (conflictEnd > cursor) {
      cursor = conflictEnd;
    } else {
      return {
        startTime: formatMinutesToHHmm(cursor),
        endTime: formatMinutesToHHmm(candidateEnd),
      };
    }
  }
  return null;
}

/**
 * Returns smart default start/end times (rounded up to the next 15m interval when dateIso is today in Asia/Colombo).
 */
export function getDefaultStartAndEndForDate(
  dateIso: string,
  now: Date = new Date()
): { startTime: string; endTime: string } {
  const clock = getColomboClockParts(now);
  if (dateIso !== clock.dateIso) {
    return { startTime: '09:00', endTime: '09:30' };
  }

  const nextQuarter = Math.ceil(clock.minutesSinceMidnight / 15) * 15;
  const startMin = Math.max(8 * 60, nextQuarter);
  if (startMin >= 23 * 60 + 30) {
    const safeStart = Math.min(clock.minutesSinceMidnight, 23 * 60 + 58);
    return {
      startTime: formatMinutesToHHmm(safeStart),
      endTime: '23:59',
    };
  }

  return {
    startTime: formatMinutesToHHmm(startMin),
    endTime: formatMinutesToHHmm(startMin + 30),
  };
}

/**
 * Steps a YYYY-MM-DD date string by deltaDays using UTC calendar math (never shifts by local TZ).
 */
export function addDaysToIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + deltaDays));
  const yy = utc.getUTCFullYear();
  const mm = String(utc.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utc.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function formatDisplayDate(dateIso: string): string {
  if (!dateIso) return '';
  const [y, m, d] = dateIso.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  }).format(utc);
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

export function formatMinutesToHHmm(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function addMinutesToHHmm(hhmm: string, deltaMinutes: number): string {
  if (!hhmm || !hhmm.includes(':')) return '';
  return formatMinutesToHHmm(toMinutes(hhmm) + deltaMinutes);
}

export function formatTime12h(hhmm: string): string {
  const [hRaw, mRaw] = hhmm.split(':').map(Number);
  const period = hRaw >= 12 ? 'PM' : 'AM';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${h12}:${String(mRaw).padStart(2, '0')} ${period}`;
}

export function formatDurationLabel(startTime: string, endTime: string): string {
  const diff = toMinutes(endTime) - toMinutes(startTime);
  if (diff <= 0) return '0m';
  const hours = Math.floor(diff / 60);
  const mins = diff % 60;
  if (hours > 0 && mins > 0) return `${hours}h ${mins}m`;
  if (hours > 0) return `${hours}h`;
  return `${mins}m`;
}

export function detectPlatformFromUrl(url: string): MeetingPlatform | null {
  const lower = url.trim().toLowerCase();
  if (!lower) return null;
  if (lower.includes('zoom.us')) return 'ZOOM';
  if (lower.includes('meet.google.com')) return 'GOOGLE_MEET';
  if (lower.includes('teams.microsoft.com') || lower.includes('teams.live.com')) {
    return 'MS_TEAMS';
  }
  return null;
}

export function isValidHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

export function formatPlatformLabel(platform: MeetingPlatform | null): string {
  switch (platform) {
    case 'ZOOM':
      return 'Zoom';
    case 'GOOGLE_MEET':
      return 'Google Meet';
    case 'MS_TEAMS':
      return 'MS Teams';
    case 'IN_PERSON':
      return 'In-Person';
    case 'OTHER':
      return 'Link';
    default:
      return 'Link';
  }
}

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function downloadBookingIcs(booking: Booking): void {
  const dateCompact = booking.bookingDate.replace(/-/g, '');
  const startCompact = `${booking.startTime.slice(0, 5).replace(':', '')}00`;
  const endCompact = `${booking.endTime.slice(0, 5).replace(':', '')}00`;
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');

  const descParts: string[] = [
    `Type: ${booking.type === 'INTERVIEW' ? 'Interview' : 'Meeting'}`,
  ];
  if (booking.attendeeName) {
    descParts.push(`Attendee: ${booking.attendeeName}`);
  }
  if (booking.meetingPlatform) {
    descParts.push(`Platform: ${formatPlatformLabel(booking.meetingPlatform)}`);
  }
  if (booking.meetingUrl) {
    descParts.push(`Meeting Link: ${booking.meetingUrl}`);
  }
  if (booking.notes) {
    descParts.push(`Notes: ${booking.notes}`);
  }

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SlotSync//Recruiter Portal Booking System//EN',
    'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Colombo',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0530',
    'TZOFFSETTO:+0530',
    'TZNAME:+0530',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:booking-${booking.id}@slotsync.recruiter-portal`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART;TZID=Asia/Colombo:${dateCompact}T${startCompact}`,
    `DTEND;TZID=Asia/Colombo:${dateCompact}T${endCompact}`,
    `SUMMARY:${escapeIcsText(booking.title)}`,
    `DESCRIPTION:${escapeIcsText(descParts.join('\n'))}`,
  ];

  if (booking.meetingUrl) {
    lines.push(`LOCATION:${escapeIcsText(booking.meetingUrl)}`);
    lines.push(`URL:${booking.meetingUrl}`);
  } else if (booking.meetingPlatform === 'IN_PERSON') {
    lines.push('LOCATION:In-Person');
  }

  lines.push('END:VEVENT', 'END:VCALENDAR');

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeSlug = booking.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'booking';
  link.href = url;
  link.download = `${booking.bookingDate}-${safeSlug}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
