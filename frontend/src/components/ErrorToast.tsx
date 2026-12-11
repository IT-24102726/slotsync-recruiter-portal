import { AlertCircle, X } from 'lucide-react';

interface ErrorToastProps {
  open: boolean;
  fading: boolean;
  title: string;
  subtitle: string;
  onDismiss: () => void;
}

export function ErrorToast({
  open,
  fading,
  title,
  subtitle,
  onDismiss,
}: ErrorToastProps) {
  if (!open) return null;

  return (
    <div
      role="status"
      aria-live="assertive"
      className={`fixed top-5 right-5 z-50 transition-all duration-300 ${
        fading
          ? 'pointer-events-none translate-y-1 opacity-0'
          : 'translate-y-0 opacity-100'
      }`}
    >
      <div className="flex max-w-sm items-center gap-3 rounded-xl border border-red-200 border-l-4 border-l-red-600 bg-white px-4 py-3 shadow-lg">
        <AlertCircle className="h-5 w-5 shrink-0 text-red-600" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="ml-1 shrink-0 rounded-lg p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
