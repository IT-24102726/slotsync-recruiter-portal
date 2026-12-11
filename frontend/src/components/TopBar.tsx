import { Clock, Menu, UserCheck } from 'lucide-react';
import { Booking } from '../types/booking';
import { getColomboClockParts } from '../utils/colomboTime';
import { ReminderBell } from './ReminderBell';

interface TopBarProps {
  now: Date;
  reminders: Booking[];
  permission: NotificationPermission | 'unsupported';
  onRequestPermission: () => Promise<void>;
  onTestAlert: () => void;
  onOpenMobileMenu: () => void;
}

export function TopBar({
  now,
  reminders,
  permission,
  onRequestPermission,
  onTestAlert,
  onOpenMobileMenu,
}: TopBarProps) {
  const clock = getColomboClockParts(now);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            className="mt-0.5 inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
              Recruiter Portal
            </h1>
            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">
              Manage daily interview schedules, team meetings, and room-free video slots.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 self-start sm:self-auto">
          {/* Live Asia/Colombo Clock Pill */}
          <div className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 px-3.5 py-1.5 text-xs font-semibold tabular-nums text-slate-800">
            <Clock className="h-3.5 w-3.5 text-blue-600" />
            <span>{clock.time12}</span>
            <span className="text-slate-300">|</span>
            <span className="text-slate-500">Asia/Colombo</span>
          </div>

          {/* Interactive Reminder Bell */}
          <ReminderBell
            reminders={reminders}
            nowMinutes={clock.minutesSinceMidnight}
            permission={permission}
            onRequestPermission={onRequestPermission}
            onTestAlert={onTestAlert}
          />

          {/* Cobalt Blue Recruiter Pill */}
          <div className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 ring-1 ring-inset ring-blue-600/20">
            <UserCheck className="h-3.5 w-3.5" />
            <span>Recruiter</span>
          </div>
        </div>
      </div>
    </header>
  );
}
