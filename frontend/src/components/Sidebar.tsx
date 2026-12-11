import {
  CalendarClock,
  CalendarDays,
  CalendarPlus,
  FolderOpen,
  LayoutDashboard,
  UserCheck,
  Users,
  X,
} from 'lucide-react';

export type SidebarNavId =
  | 'overview'
  | 'book'
  | 'interviews'
  | 'meetings'
  | 'calendar'
  | 'workspace';

interface SidebarProps {
  activeNav: SidebarNavId;
  onSelectNav: (nav: SidebarNavId) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export function Sidebar({
  activeNav,
  onSelectNav,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const navItems: Array<{
    id: SidebarNavId;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'book', label: 'Book a Slot', icon: CalendarPlus },
    { id: 'interviews', label: 'Interviews', icon: UserCheck },
    { id: 'meetings', label: 'Meetings', icon: Users },
    { id: 'calendar', label: 'Calendar', icon: CalendarDays },
    { id: 'workspace', label: 'Workspace', icon: FolderOpen },
  ];

  const renderContent = () => (
    <div className="flex h-full flex-col justify-between bg-white">
      <div>
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-5">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600 text-white shadow-xs">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div className="leading-tight">
              <div className="text-sm font-bold tracking-wide text-slate-900">
                SLOTSYNC
              </div>
              <div className="text-[10px] font-semibold uppercase tracking-[0.14em] text-slate-400">
                RECRUITER PORTAL
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 lg:hidden"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Portal navigation" className="mt-4 space-y-1 px-2.5">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeNav === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onSelectNav(item.id);
                  onCloseMobile();
                }}
                className={`relative flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm transition ${
                  isActive
                    ? 'bg-blue-50 font-medium text-blue-700'
                    : 'font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-4 w-4 shrink-0 ${
                    isActive ? 'text-blue-600' : 'text-slate-400'
                  }`}
                />
                <span>{item.label}</span>
                {isActive && (
                  <span
                    aria-hidden="true"
                    className="absolute right-0 top-1.5 bottom-1.5 w-[3px] rounded-l-full bg-blue-600"
                  />
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Recruiter Profile Badge */}
      <div className="border-t border-slate-200 p-3.5">
        <div className="flex items-center gap-3 rounded-xl bg-slate-50 px-3 py-2.5 ring-1 ring-slate-200/80">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-600 text-xs font-bold text-white">
            R
          </div>
          <div className="min-w-0">
            <div className="truncate text-sm font-semibold text-slate-900">Recruiter</div>
            <div className="truncate text-[11px] font-medium text-slate-500">
              Asia/Colombo (UTC+05:30)
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return (
    <>
      {/* Desktop Fixed Sidebar */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 border-r border-slate-200 bg-white lg:block">
        {renderContent()}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs"
            onClick={onCloseMobile}
          />
          <aside className="fixed inset-y-0 left-0 w-60 border-r border-slate-200 bg-white shadow-xl">
            {renderContent()}
          </aside>
        </div>
      )}
    </>
  );
}
