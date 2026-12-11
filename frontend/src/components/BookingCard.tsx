import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  FolderOpen,
  MapPin,
  Trash2,
  User,
  Video,
} from 'lucide-react';
import { Booking } from '../types/booking';
import {
  downloadBookingIcs,
  formatDurationLabel,
  formatPlatformLabel,
  formatTime12h,
  toMinutes,
} from '../utils/colomboTime';

interface BookingCardProps {
  booking: Booking;
  isToday: boolean;
  colomboMinutes: number;
  isNextUpcoming: boolean;
  onDelete: (id: number) => Promise<void>;
  onOpenWorkspace: (booking: Booking) => void;
}

function formatCountdown(minutesUntil: number): string {
  if (minutesUntil < 60) {
    return `Starts in ${minutesUntil}m`;
  }
  const hrs = Math.floor(minutesUntil / 60);
  const mins = minutesUntil % 60;
  return mins > 0 ? `Starts in ${hrs}h ${mins}m` : `Starts in ${hrs}h`;
}

export function BookingCard({
  booking,
  isToday,
  colomboMinutes,
  isNextUpcoming,
  onDelete,
  onOpenWorkspace,
}: BookingCardProps) {
  const [copied, setCopied] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const startMin = toMinutes(booking.startTime);
  const endMin = toMinutes(booking.endTime);

  const isLiveNow = isToday && colomboMinutes >= startMin && colomboMinutes < endMin;
  const isCompleted = isToday && colomboMinutes >= endMin;
  const minutesUntil = startMin - colomboMinutes;

  const isInterview = booking.type === 'INTERVIEW';
  const durationLabel = formatDurationLabel(booking.startTime, booking.endTime);

  const handleCopyLink = async () => {
    if (!booking.meetingUrl) return;
    try {
      await navigator.clipboard.writeText(booking.meetingUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      const input = document.createElement('input');
      input.value = booking.meetingUrl;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  const handleConfirmDelete = async () => {
    setDeleting(true);
    try {
      await onDelete(booking.id);
    } finally {
      setDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <article
      className={`group relative rounded-2xl border bg-white p-4 shadow-2xs transition-all sm:p-5 ${
        isLiveNow
          ? 'border-blue-500 ring-2 ring-blue-500/15'
          : isCompleted
            ? 'border-slate-200/80 bg-slate-50/70 opacity-85'
            : 'border-slate-200 hover:border-slate-300 hover:shadow-sm'
      }`}
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 flex-1 space-y-2.5">
          {/* Top badges row */}
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                isInterview
                  ? 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20'
                  : 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20'
              }`}
            >
              {isInterview ? 'Interview' : 'Meeting'}
            </span>

            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              <Clock className="h-3 w-3 text-slate-500" />
              <span>{durationLabel}</span>
            </span>

            {booking.completed && (
              <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                <CheckCircle2 className="h-3 w-3" />
                Completed
              </span>
            )}

            {isLiveNow && !booking.completed && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-inset ring-rose-600/20">
                <span className="relative flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-rose-500 opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-rose-600" />
                </span>
                Live Now
              </span>
            )}

            {!isLiveNow && isNextUpcoming && minutesUntil > 0 && (
              <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-800 ring-1 ring-inset ring-amber-600/20">
                {formatCountdown(minutesUntil)}
              </span>
            )}

            {booking.meetingPlatform === 'IN_PERSON' && !booking.meetingUrl && (
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-700">
                <MapPin className="h-3 w-3 text-slate-500" />
                In-Person
              </span>
            )}
          </div>

          {/* Time & Title */}
          <div>
            <div className="flex flex-wrap items-baseline gap-2">
              <p className="text-sm font-bold tabular-nums text-blue-700">
                {formatTime12h(booking.startTime)} – {formatTime12h(booking.endTime)}
              </p>
              <span className="text-xs font-medium tabular-nums text-slate-400">
                ({booking.startTime}–{booking.endTime})
              </span>
            </div>
            <h3
              className={`mt-1 text-base font-bold break-words ${
                booking.completed ? 'line-through text-slate-400' : 'text-slate-900'
              }`}
            >
              {booking.title}
            </h3>
          </div>

          {/* Optional metadata */}
          {(booking.attendeeName || booking.notes) && (
            <div className="space-y-1 text-sm text-slate-600">
              {booking.attendeeName && (
                <div className="flex items-center gap-1.5">
                  <User className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <span className="font-medium text-slate-700">{booking.attendeeName}</span>
                </div>
              )}
              {booking.notes && (
                <div className="flex items-start gap-1.5">
                  <FileText className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400" />
                  <p className="text-xs leading-relaxed text-slate-500 break-words">
                    {booking.notes}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Video platform controls */}
          {booking.meetingUrl && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <span className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700">
                <Video className="h-3.5 w-3.5 text-blue-600" />
                {formatPlatformLabel(booking.meetingPlatform)}
              </span>

              <a
                href={booking.meetingUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1"
              >
                <span>Join Meeting</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>

              <button
                type="button"
                onClick={handleCopyLink}
                title="Copy meeting URL"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-blue-600"
              >
                {copied ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-blue-600" />
                    <span className="text-blue-700">Copied!</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                    <span>Copy Link</span>
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Right Quick Actions */}
        <div className="flex shrink-0 flex-row flex-wrap items-center gap-2 border-t border-slate-100 pt-3 sm:flex-col sm:items-end sm:border-t-0 sm:pt-0">
          <button
            type="button"
            onClick={() => onOpenWorkspace(booking)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
          >
            <FolderOpen className="h-3.5 w-3.5 text-blue-600" />
            <span>Workspace</span>
          </button>

          <button
            type="button"
            onClick={() => downloadBookingIcs(booking)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition hover:border-slate-300 hover:bg-slate-50"
          >
            <Download className="h-3.5 w-3.5 text-blue-600" />
            <span>Download .ics</span>
          </button>

          {!confirmingDelete ? (
            <button
              type="button"
              onClick={() => setConfirmingDelete(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-transparent px-2.5 py-1.5 text-xs font-medium text-slate-500 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-700"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 p-1">
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="rounded-md bg-rose-600 px-2 py-1 text-xs font-semibold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                {deleting ? 'Removing...' : 'Confirm'}
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={() => setConfirmingDelete(false)}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-600 hover:bg-white"
              >
                Keep
              </button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}
