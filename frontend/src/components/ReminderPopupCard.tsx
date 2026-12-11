import { BellRing, ExternalLink, X } from 'lucide-react';

export interface ActiveReminderAlert {
  id: string;
  badge: string;
  variant: 'warning' | 'live';
  title: string;
  timeWindow: string;
  meetingUrl?: string | null;
}

interface ReminderPopupCardProps {
  alert: ActiveReminderAlert | null;
  onDismiss: () => void;
}

export function ReminderPopupCard({ alert, onDismiss }: ReminderPopupCardProps) {
  if (!alert) return null;

  const isWarning = alert.variant === 'warning';

  return (
    <div
      role="alert"
      aria-live="assertive"
      className="fixed top-5 right-5 z-50 w-96 max-w-[calc(100vw-2rem)]"
    >
      <div
        className={`rounded-xl border bg-white p-4 shadow-xl border-l-4 ${
          isWarning
            ? 'border-amber-200 border-l-amber-500'
            : 'border-blue-200 border-l-blue-600'
        }`}
      >
        <div className="flex items-start gap-3">
          <div
            className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              isWarning
                ? 'bg-amber-50 text-amber-600'
                : 'bg-blue-50 text-blue-600'
            }`}
          >
            <BellRing className="h-5 w-5" />
          </div>

          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span
                className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-bold ${
                  isWarning
                    ? 'bg-amber-50 text-amber-800 ring-1 ring-inset ring-amber-500/20'
                    : 'bg-blue-50 text-blue-700 ring-1 ring-inset ring-blue-600/20'
                }`}
              >
                {alert.badge}
              </span>
              <button
                type="button"
                onClick={onDismiss}
                aria-label="Dismiss reminder"
                className="rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="text-sm font-bold text-slate-900 break-words">
              {alert.title}
            </p>
            <p className="text-xs font-medium tabular-nums text-slate-500">
              {alert.timeWindow}
            </p>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              {alert.meetingUrl && (
                <a
                  href={alert.meetingUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700"
                >
                  <span>Join Meeting</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
