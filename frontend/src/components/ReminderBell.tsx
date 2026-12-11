import { useEffect, useRef, useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ExternalLink,
  Volume2,
} from 'lucide-react';
import { Booking } from '../types/booking';
import { formatTime12h, toMinutes } from '../utils/colomboTime';

interface ReminderBellProps {
  reminders: Booking[];
  nowMinutes: number;
  permission: NotificationPermission | 'unsupported';
  onRequestPermission: () => Promise<void>;
  onTestAlert: () => void;
}

export function ReminderBell({
  reminders,
  nowMinutes,
  permission,
  onRequestPermission,
  onTestAlert,
}: ReminderBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, [open]);

  const count = reminders.length;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-expanded={open}
        aria-label={`Upcoming reminders (${count})`}
        title={
          count > 0
            ? `${count} active or upcoming slot${count === 1 ? '' : 's'} today`
            : 'No upcoming reminders today'
        }
        className={`relative inline-flex h-9 w-9 items-center justify-center rounded-full border transition focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-1 ${
          open
            ? 'border-blue-600 bg-blue-50 text-blue-700'
            : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50'
        }`}
      >
        <Bell className="h-4 w-4" />
        {count > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-blue-600 px-1 text-[10px] font-bold text-white">
            {count}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Upcoming Reminders"
          className="absolute right-0 mt-2 w-96 max-w-[calc(100vw-2rem)] rounded-xl border border-slate-200 bg-white p-4 shadow-xl z-50"
        >
          {/* Popover Header */}
          <div className="space-y-2.5 border-b border-slate-100 pb-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Upcoming Reminders
              </h3>
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                Asia/Colombo
              </span>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              {permission === 'default' && (
                <button
                  type="button"
                  onClick={() => void onRequestPermission()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-100"
                >
                  <BellRing className="h-3.5 w-3.5" />
                  <span>Enable Browser Alerts</span>
                </button>
              )}

              {permission === 'granted' && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Desktop Alerts On</span>
                </span>
              )}

              {permission === 'denied' && (
                <span className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-600">
                  <BellOff className="h-3.5 w-3.5" />
                  <span>Alerts Blocked</span>
                </span>
              )}

              {permission === 'unsupported' && (
                <span className="inline-flex items-center gap-1.5 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-500">
                  In-App Alerts Only
                </span>
              )}

              <button
                type="button"
                onClick={onTestAlert}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Test Alert</span>
              </button>
            </div>
          </div>

          {/* Reminder List */}
          {count === 0 ? (
            <div className="py-7 text-center">
              <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600" />
              <p className="mt-2 text-xs font-medium text-slate-600">
                All caught up — no upcoming slots left today.
              </p>
            </div>
          ) : (
            <ul className="mt-3 max-h-72 space-y-2.5 overflow-y-auto pr-0.5">
              {reminders.map((booking) => {
                const startMin = toMinutes(booking.startTime);
                const endMin = toMinutes(booking.endTime);
                const isLive = nowMinutes >= startMin && nowMinutes < endMin;
                const minsUntil = startMin - nowMinutes;
                const isImminent = !isLive && minsUntil >= 0 && minsUntil <= 15;
                const isInterview = booking.type === 'INTERVIEW';

                let statusBadge: { label: string; className: string };
                if (isLive) {
                  statusBadge = {
                    label: 'Live Now',
                    className:
                      'border border-emerald-200 bg-emerald-50 text-emerald-700',
                  };
                } else if (isImminent) {
                  statusBadge = {
                    label: minsUntil === 0 ? 'Starting Now' : `Starts in ${minsUntil}m`,
                    className:
                      'border border-amber-200 bg-amber-50 text-amber-800',
                  };
                } else {
                  statusBadge = {
                    label: 'Scheduled',
                    className: 'bg-slate-100 text-slate-600',
                  };
                }

                return (
                  <li
                    key={booking.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/60 p-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isInterview
                                ? 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20'
                                : 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20'
                            }`}
                          >
                            {isInterview ? 'Interview' : 'Meeting'}
                          </span>
                          <span
                            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusBadge.className}`}
                          >
                            {statusBadge.label}
                          </span>
                        </div>

                        <p className="truncate text-sm font-semibold text-slate-900">
                          {booking.title}
                        </p>
                        <p className="text-xs font-medium tabular-nums text-slate-500">
                          {formatTime12h(booking.startTime)} – {formatTime12h(booking.endTime)}
                        </p>
                      </div>

                      {booking.meetingUrl && (
                        <a
                          href={booking.meetingUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700"
                        >
                          <span>Join</span>
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
