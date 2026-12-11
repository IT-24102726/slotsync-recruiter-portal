import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ExternalLink,
  FileText,
  FolderOpen,
  Image as ImageIcon,
  ImagePlus,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Trash2,
  Upload,
  User,
  Video,
  X,
} from 'lucide-react';
import {
  BookingApiError,
  deleteBookingDocument,
  deleteBookingScreenshot,
  fetchAllBookings,
  updateBookingArtifacts,
  uploadBookingDocument,
  uploadBookingScreenshot,
} from '../api/bookingsApi';
import { Booking, DocLinkItem, ScreenshotItem } from '../types/booking';
import {
  formatDisplayDate,
  formatTime12h,
  isValidHttpUrl,
} from '../utils/colomboTime';

interface WorkspaceViewProps {
  initialBookingId: number | null;
  onBookingArtifactsUpdated: (updated: Booking) => void;
}

type WorkspaceFilter = 'ALL' | 'RECORDINGS' | 'COMPLETED';

function parseDocLinks(raw: string | null): DocLinkItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DocLinkItem =>
        Boolean(item) && typeof item.title === 'string'
    );
  } catch {
    return [];
  }
}

function parseScreenshots(raw: string | null): ScreenshotItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is ScreenshotItem =>
        Boolean(item) &&
        typeof item.caption === 'string' &&
        typeof item.url === 'string'
    );
  } catch {
    return [];
  }
}

function formatShortSessionDate(dateIso: string): string {
  const [y, m, d] = dateIso.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  }).format(utc);
}

export function WorkspaceView({
  initialBookingId,
  onBookingArtifactsUpdated,
}: WorkspaceViewProps) {
  const [sessions, setSessions] = useState<Booking[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [filter, setFilter] = useState<WorkspaceFilter>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedId, setSelectedId] = useState<number | null>(initialBookingId);

  // Editor state for selected booking
  const [recordingUrl, setRecordingUrl] = useState<string>('');
  const [docLinks, setDocLinks] = useState<DocLinkItem[]>([]);
  const [screenshots, setScreenshots] = useState<ScreenshotItem[]>([]);
  const [summaryNotes, setSummaryNotes] = useState<string>('');

  // Draft inputs for adding a new doc or screenshot
  const [newDocTitle, setNewDocTitle] = useState<string>('');
  const [newDocUrl, setNewDocUrl] = useState<string>('');
  const [newShotCaption, setNewShotCaption] = useState<string>('');
  const [newShotUrl, setNewShotUrl] = useState<string>('');
  const [brokenImages, setBrokenImages] = useState<Record<string, boolean>>({});
  const [dragOverImage, setDragOverImage] = useState<boolean>(false);
  const [previewShot, setPreviewShot] = useState<ScreenshotItem | null>(null);

  const [uploadingDoc, setUploadingDoc] = useState<boolean>(false);
  const [uploadingShot, setUploadingShot] = useState<boolean>(false);
  const [editorError, setEditorError] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const docFileInputRef = useRef<HTMLInputElement>(null);
  const shotFileInputRef = useRef<HTMLInputElement>(null);

  // Toast state
  const [toast, setToast] = useState<{
    open: boolean;
    title: string;
    subtitle: string;
  }>({
    open: false,
    title: '',
    subtitle: '',
  });
  const toastTimerRef = useRef<number | null>(null);

  const showToast = (title: string, subtitle: string) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ open: true, title, subtitle });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => ({ ...prev, open: false }));
    }, 3500);
  };

  const loadSessions = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const all = await fetchAllBookings();
      setSessions(all);
      setSelectedId((prev) => {
        if (initialBookingId && all.some((b) => b.id === initialBookingId)) {
          return initialBookingId;
        }
        if (prev && all.some((b) => b.id === prev)) {
          return prev;
        }
        return all.length > 0 ? all[0].id : null;
      });
    } catch (err) {
      if (err instanceof BookingApiError && (err.status === 404 || err.status === 405)) {
        setLoadError(
          'Backend endpoint /api/bookings/all is unavailable. Please restart the Spring Boot backend server.'
        );
      } else {
        const msg =
          err instanceof Error ? err.message : 'Unable to load workspace sessions.';
        setLoadError(
          msg === 'Failed to fetch'
            ? 'Failed to fetch from http://localhost:8080. Ensure the Spring Boot backend is running and restarted with the latest build.'
            : msg
        );
      }
    } finally {
      setLoading(false);
    }
  }, [initialBookingId]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (initialBookingId && sessions.some((b) => b.id === initialBookingId)) {
      setSelectedId(initialBookingId);
    }
  }, [initialBookingId, sessions]);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Close screenshot preview modal on Escape
  useEffect(() => {
    if (!previewShot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewShot(null);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [previewShot]);

  const selectedBooking = useMemo(
    () => sessions.find((b) => b.id === selectedId) ?? null,
    [sessions, selectedId]
  );

  // Populate editor fields when selected booking changes
  useEffect(() => {
    setEditorError(null);
    setNewDocTitle('');
    setNewDocUrl('');
    setNewShotCaption('');
    setNewShotUrl('');
    setBrokenImages({});

    if (!selectedBooking) {
      setRecordingUrl('');
      setDocLinks([]);
      setScreenshots([]);
      setSummaryNotes('');
      return;
    }

    setRecordingUrl(selectedBooking.recordingUrl ?? '');
    setDocLinks(parseDocLinks(selectedBooking.docLinksJson));
    setScreenshots(parseScreenshots(selectedBooking.screenshotUrlsJson));
    setSummaryNotes(selectedBooking.summaryNotes ?? '');
  }, [selectedBooking?.id]);

  const syncUpdatedBooking = (updated: Booking) => {
    setSessions((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setDocLinks(parseDocLinks(updated.docLinksJson));
    setScreenshots(parseScreenshots(updated.screenshotUrlsJson));
    onBookingArtifactsUpdated(updated);
  };

  const filteredSessions = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return sessions.filter((session) => {
      if (filter === 'RECORDINGS' && !session.recordingUrl) {
        return false;
      }
      if (filter === 'COMPLETED' && !session.completed) {
        return false;
      }
      if (q) {
        const titleMatch = session.title.toLowerCase().includes(q);
        const attendeeMatch = (session.attendeeName ?? '').toLowerCase().includes(q);
        const dateMatch = session.bookingDate.includes(q);
        return titleMatch || attendeeMatch || dateMatch;
      }
      return true;
    });
  }, [sessions, filter, searchQuery]);

  const handleAddDocOrNote = () => {
    setEditorError(null);
    const title = newDocTitle.trim();
    const url = newDocUrl.trim();
    if (!title) {
      setEditorError('Document title is required.');
      return;
    }
    if (url && !isValidHttpUrl(url)) {
      setEditorError('Optional URL must start with http:// or https://.');
      return;
    }
    const next: DocLinkItem[] = [
      ...docLinks,
      {
        id: `doc-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        url: url || undefined,
        isFile: false,
      },
    ];
    if (JSON.stringify(next).length > 4000) {
      setEditorError('Document items exceed maximum storage size (4000 characters).');
      return;
    }
    setDocLinks(next);
    setNewDocTitle('');
    setNewDocUrl('');
  };

  const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

  const handleUploadDocFile = async (file: File) => {
    if (!selectedBooking) return;
    setEditorError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setEditorError('File exceeds the 25MB upload limit.');
      return;
    }
    setUploadingDoc(true);
    try {
      const updated = await uploadBookingDocument(
        selectedBooking.id,
        file,
        newDocTitle
      );
      syncUpdatedBooking(updated);
      setNewDocTitle('');
      showToast('Document uploaded', `${file.name} attached to this session.`);
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : 'Failed to upload document.'
      );
    } finally {
      setUploadingDoc(false);
    }
  };

  const handleRemoveDoc = async (doc: DocLinkItem, idx: number) => {
    if (!selectedBooking) return;
    setEditorError(null);
    if (doc.isFile && doc.id) {
      try {
        const updated = await deleteBookingDocument(selectedBooking.id, doc.id);
        syncUpdatedBooking(updated);
        showToast('Document removed', `${doc.title} was deleted.`);
      } catch (err) {
        setEditorError(
          err instanceof Error ? err.message : 'Failed to delete document.'
        );
      }
    } else {
      setDocLinks((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handleUploadScreenshotFile = async (file: File) => {
    if (!selectedBooking) return;
    setEditorError(null);
    if (file.size > MAX_UPLOAD_BYTES) {
      setEditorError('File exceeds the 25MB upload limit.');
      return;
    }
    setUploadingShot(true);
    try {
      const updated = await uploadBookingScreenshot(
        selectedBooking.id,
        file,
        newShotCaption
      );
      syncUpdatedBooking(updated);
      setNewShotCaption('');
      showToast('Screenshot uploaded', 'Image added to session gallery.');
    } catch (err) {
      setEditorError(
        err instanceof Error ? err.message : 'Failed to upload screenshot.'
      );
    } finally {
      setUploadingShot(false);
    }
  };

  const handleAddScreenshotUrl = () => {
    setEditorError(null);
    const caption = newShotCaption.trim() || 'Meeting Screenshot';
    const url = newShotUrl.trim();
    if (!url) {
      setEditorError('Paste an image file above or enter a screenshot URL to add.');
      return;
    }
    if (!isValidHttpUrl(url)) {
      setEditorError('Optional screenshot URL must start with http:// or https://.');
      return;
    }
    const next: ScreenshotItem[] = [
      ...screenshots,
      {
        id: `shot-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        caption,
        url,
      },
    ];
    if (JSON.stringify(next).length > 4000) {
      setEditorError('Screenshots exceed maximum storage size (4000 characters).');
      return;
    }
    setScreenshots(next);
    setNewShotCaption('');
    setNewShotUrl('');
  };

  const handleRemoveScreenshot = async (shot: ScreenshotItem, idx: number) => {
    if (!selectedBooking) return;
    setEditorError(null);
    if (shot.id && shot.url.includes('/uploads/screenshots/')) {
      try {
        const updated = await deleteBookingScreenshot(selectedBooking.id, shot.id);
        syncUpdatedBooking(updated);
        showToast('Screenshot removed', `${shot.caption} was deleted.`);
      } catch (err) {
        setEditorError(
          err instanceof Error ? err.message : 'Failed to delete screenshot.'
        );
      }
    } else {
      setScreenshots((prev) => prev.filter((_, i) => i !== idx));
    }
  };

  const handlePasteScreenshot = (e: React.ClipboardEvent<HTMLDivElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) {
          e.preventDefault();
          void handleUploadScreenshotFile(file);
          break;
        }
      }
    }
  };

  const handleSaveWorkspace = async () => {
    if (!selectedBooking) return;
    setEditorError(null);

    const trimmedRec = recordingUrl.trim();
    if (trimmedRec && !isValidHttpUrl(trimmedRec)) {
      setEditorError('Recording URL must start with http:// or https:// when provided.');
      return;
    }

    const docLinksJson = docLinks.length > 0 ? JSON.stringify(docLinks) : null;
    const screenshotUrlsJson =
      screenshots.length > 0 ? JSON.stringify(screenshots) : null;

    if (docLinksJson && docLinksJson.length > 4000) {
      setEditorError('Document items exceed maximum storage size (4000 characters).');
      return;
    }
    if (screenshotUrlsJson && screenshotUrlsJson.length > 4000) {
      setEditorError('Screenshots exceed maximum storage size (4000 characters).');
      return;
    }

    setSaving(true);
    try {
      const updated = await updateBookingArtifacts(selectedBooking.id, {
        recordingUrl: trimmedRec || null,
        docLinksJson,
        screenshotUrlsJson,
        summaryNotes: summaryNotes.trim() || null,
      });

      syncUpdatedBooking(updated);
      showToast(
        'Workspace saved',
        'Session recording, documents, screenshots, and summary saved.'
      );
    } catch (err) {
      if (err instanceof BookingApiError) {
        setEditorError(err.payload.message || err.message);
      } else {
        setEditorError(
          err instanceof Error ? err.message : 'Failed to save workspace artifacts.'
        );
      }
    } finally {
      setSaving(false);
    }
  };

  const hasValidRecordingUrl =
    Boolean(recordingUrl.trim()) && isValidHttpUrl(recordingUrl);

  return (
    <section className="space-y-5">
      {/* Top-Right Toast */}
      {toast.open && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 right-5 z-50"
        >
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 border-l-4 border-l-emerald-600 bg-white px-4 py-3 shadow-lg">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">{toast.title}</p>
              <p className="text-xs text-slate-500">{toast.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={() => setToast((prev) => ({ ...prev, open: false }))}
              aria-label="Dismiss notification"
              className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Full-Size Screenshot Preview Modal */}
      {previewShot && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewShot.caption}
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/75 p-4 backdrop-blur-xs"
          onClick={() => setPreviewShot(null)}
        >
          <div
            className="max-h-[90vh] w-full max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3.5">
              <p className="truncate text-sm font-bold text-slate-900">
                {previewShot.caption}
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={previewShot.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-50"
                >
                  <span>Open Original</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewShot(null)}
                  aria-label="Close preview"
                  className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>
            <div className="flex max-h-[75vh] items-center justify-center overflow-auto bg-slate-950 p-4">
              <img
                src={previewShot.url}
                alt={previewShot.caption}
                className="max-h-[70vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* Workspace Header Card */}
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <FolderOpen className="h-5 w-5 text-blue-600" />
              <h2 className="text-lg font-bold text-slate-900">
                Session Workspace
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-500">
              Upload PDFs, screenshots, optional recording links, and takeaways for any interview or meeting.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void loadSessions()}
            className="inline-flex items-center gap-1.5 self-start rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-semibold text-slate-700 transition hover:bg-white sm:self-auto"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh Sessions</span>
          </button>
        </div>
      </div>

      {/* 2-Column Workspace */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Left Column: Searchable Bookings List */}
        <div className="lg:col-span-5 xl:col-span-4 space-y-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search session, candidate, or date..."
              className="w-full rounded-xl border border-slate-200 bg-slate-50 py-2 pl-9 pr-8 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear workspace search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Filter Pills */}
          <div className="flex flex-wrap gap-1.5">
            {(
              [
                { key: 'ALL', label: 'All Sessions' },
                { key: 'RECORDINGS', label: 'With Recordings' },
                { key: 'COMPLETED', label: 'Completed' },
              ] as const
            ).map((pill) => {
              const active = filter === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => setFilter(pill.key)}
                  className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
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

          {loadError && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
              {loadError}
            </div>
          )}

          {loading ? (
            <div className="space-y-2.5 py-2">
              {[1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="h-24 animate-pulse rounded-xl border border-slate-200 bg-slate-50"
                />
              ))}
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50/70 p-6 text-center">
              <FolderOpen className="mx-auto h-6 w-6 text-slate-400" />
              <p className="mt-2 text-xs font-medium text-slate-600">
                No matching sessions found.
              </p>
            </div>
          ) : (
            <ul className="max-h-[620px] space-y-2 overflow-y-auto pr-0.5">
              {filteredSessions.map((session) => {
                const isSelected = session.id === selectedId;
                const isInterview = session.type === 'INTERVIEW';
                const docsCount = parseDocLinks(session.docLinksJson).length;
                const shotsCount = parseScreenshots(session.screenshotUrlsJson).length;
                const hasRec = Boolean(session.recordingUrl);

                return (
                  <li key={session.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(session.id)}
                      className={`w-full rounded-xl border p-3 text-left transition ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/60 ring-1 ring-blue-600'
                          : 'border-slate-200 bg-white hover:border-blue-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="text-[11px] font-semibold text-slate-500">
                          {formatShortSessionDate(session.bookingDate)}
                        </span>
                        <div className="flex items-center gap-1">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              isInterview
                                ? 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20'
                                : 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20'
                            }`}
                          >
                            {isInterview ? 'Interview' : 'Meeting'}
                          </span>
                          {session.completed && (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                              <CheckCircle2 className="h-2.5 w-2.5" />
                              Done
                            </span>
                          )}
                        </div>
                      </div>

                      <p className="mt-1 truncate text-sm font-bold text-slate-900">
                        {session.title}
                      </p>
                      <p className="text-xs font-medium tabular-nums text-blue-700">
                        {formatTime12h(session.startTime)} – {formatTime12h(session.endTime)}
                      </p>

                      {(hasRec || docsCount > 0 || shotsCount > 0) && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold">
                          {hasRec && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-blue-50 px-1.5 py-0.5 text-blue-700">
                              <Video className="h-3 w-3" />
                              Recording
                            </span>
                          )}
                          {docsCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-700">
                              <FileText className="h-3 w-3" />
                              {docsCount} {docsCount === 1 ? 'Doc' : 'Docs'}
                            </span>
                          )}
                          {shotsCount > 0 && (
                            <span className="inline-flex items-center gap-1 rounded-md bg-slate-100 px-1.5 py-0.5 text-slate-700">
                              <ImageIcon className="h-3 w-3" />
                              {shotsCount}
                            </span>
                          )}
                        </div>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Right Column: Session Artifact Editor & Viewer */}
        <div className="lg:col-span-7 xl:col-span-8 rounded-2xl border border-slate-200 bg-white p-5 shadow-2xs sm:p-6">
          {!selectedBooking ? (
            <div className="flex flex-col items-center justify-center py-16 text-center">
              <FolderOpen className="h-10 w-10 text-slate-300" />
              <h3 className="mt-3 text-base font-bold text-slate-800">
                Select a session to open its workspace
              </h3>
              <p className="mt-1 max-w-sm text-xs text-slate-500">
                Choose any interview or meeting on the left to attach recordings, PDFs, screenshots, and notes.
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Session Header */}
              <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        selectedBooking.type === 'INTERVIEW'
                          ? 'bg-violet-50 text-violet-700 ring-1 ring-inset ring-violet-600/20'
                          : 'bg-sky-50 text-sky-700 ring-1 ring-inset ring-sky-600/20'
                      }`}
                    >
                      {selectedBooking.type === 'INTERVIEW' ? 'Interview' : 'Meeting'}
                    </span>
                    {selectedBooking.completed && (
                      <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Completed
                      </span>
                    )}
                  </div>
                  <h3 className="text-lg font-bold text-slate-900">
                    {selectedBooking.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500">
                    <span>
                      {formatDisplayDate(selectedBooking.bookingDate)} •{' '}
                      <span className="font-semibold text-blue-700">
                        {formatTime12h(selectedBooking.startTime)} –{' '}
                        {formatTime12h(selectedBooking.endTime)}
                      </span>{' '}
                      (Asia/Colombo)
                    </span>
                    {selectedBooking.attendeeName && (
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <User className="h-3.5 w-3.5 text-slate-400" />
                        {selectedBooking.attendeeName}
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {editorError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  <span>{editorError}</span>
                </div>
              )}

              {/* 1. Recording Link (Optional) */}
              <div className="space-y-2">
                <label
                  htmlFor="workspace-recording-url"
                  className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600"
                >
                  <Video className="h-4 w-4 text-blue-600" />
                  <span>Recording Link (Optional)</span>
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="workspace-recording-url"
                    type="url"
                    maxLength={1000}
                    value={recordingUrl}
                    onChange={(e) => {
                      setRecordingUrl(e.target.value);
                      setEditorError(null);
                    }}
                    placeholder="https://zoom.us/rec/share/... (leave blank if none)"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  {hasValidRecordingUrl ? (
                    <a
                      href={recordingUrl.trim()}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white shadow-2xs transition hover:bg-blue-700"
                    >
                      <Video className="h-3.5 w-3.5" />
                      <span>Watch Recording</span>
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  ) : (
                    <span className="inline-flex shrink-0 cursor-not-allowed items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-400">
                      <Video className="h-3.5 w-3.5" />
                      <span>Watch Recording</span>
                    </span>
                  )}
                </div>
              </div>

              {/* 2. Documents (Resumes, Agendas, PDFs) */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <FileText className="h-4 w-4 text-blue-600" />
                    <span>Documents (Resumes, Agendas, PDFs)</span>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    {docLinks.length}
                  </span>
                </div>

                {docLinks.length > 0 && (
                  <ul className="space-y-2">
                    {docLinks.map((doc, idx) => (
                      <li
                        key={`${doc.id ?? doc.title}-${idx}`}
                        className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <FileText className="h-4 w-4 shrink-0 text-blue-600" />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <p className="truncate text-xs font-semibold text-slate-900">
                                {doc.title}
                              </p>
                              {doc.isFile ? (
                                <span className="rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                                  File
                                </span>
                              ) : !doc.url ? (
                                <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600">
                                  Note
                                </span>
                              ) : null}
                            </div>
                            {doc.url && (
                              <p className="truncate text-[11px] text-slate-400">
                                {doc.url}
                              </p>
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          {doc.url && (
                            <a
                              href={doc.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                            >
                              <span>{doc.isFile ? 'Open PDF / File' : 'Open'}</span>
                              <ExternalLink className="h-3 w-3" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRemoveDoc(doc, idx)}
                            aria-label={`Remove ${doc.title}`}
                            className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                  <input
                    type="text"
                    value={newDocTitle}
                    onChange={(e) => setNewDocTitle(e.target.value)}
                    placeholder="Title (optional for file upload)"
                    className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <input
                    type="url"
                    value={newDocUrl}
                    onChange={(e) => setNewDocUrl(e.target.value)}
                    placeholder="Optional URL (leave blank if none)"
                    className="sm:col-span-4 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={handleAddDocOrNote}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add</span>
                  </button>

                  <input
                    ref={docFileInputRef}
                    type="file"
                    accept=".pdf,.doc,.docx,.txt,.png,.jpg,.jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) {
                        void handleUploadDocFile(file);
                      }
                    }}
                  />
                  <button
                    type="button"
                    disabled={uploadingDoc}
                    onClick={() => docFileInputRef.current?.click()}
                    className="sm:col-span-2 inline-flex items-center justify-center gap-1 rounded-xl border border-blue-200 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700 transition hover:bg-blue-100 disabled:opacity-60"
                  >
                    {uploadingDoc ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Upload className="h-3.5 w-3.5" />
                    )}
                    <span>{uploadingDoc ? 'Uploading' : 'Upload File'}</span>
                  </button>
                </div>
              </div>

              {/* 3. Meeting Screenshots (Upload / Drop / Paste + Optional URL) */}
              <div
                onPaste={handlePasteScreenshot}
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-4"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-slate-600">
                    <ImageIcon className="h-4 w-4 text-blue-600" />
                    <span>Meeting Screenshots</span>
                  </div>
                  <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-slate-600 ring-1 ring-slate-200">
                    {screenshots.length}
                  </span>
                </div>

                {/* Upload / Drop / Paste Zone */}
                <div className="space-y-2.5">
                  <input
                    type="text"
                    value={newShotCaption}
                    onChange={(e) => setNewShotCaption(e.target.value)}
                    placeholder="Optional caption before uploading (e.g., Whiteboard diagram)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />

                  <input
                    ref={shotFileInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.webp,image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (file) {
                        void handleUploadScreenshotFile(file);
                      }
                    }}
                  />

                  <div
                    role="button"
                    tabIndex={0}
                    onClick={() => shotFileInputRef.current?.click()}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        shotFileInputRef.current?.click();
                      }
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverImage(true);
                    }}
                    onDragLeave={() => setDragOverImage(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOverImage(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) {
                        void handleUploadScreenshotFile(file);
                      }
                    }}
                    className={`flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition ${
                      dragOverImage
                        ? 'border-blue-500 bg-blue-50/70'
                        : 'border-slate-300 bg-white hover:border-blue-400 hover:bg-blue-50/30'
                    }`}
                  >
                    {uploadingShot ? (
                      <Loader2 className="h-6 w-6 animate-spin text-blue-600" />
                    ) : (
                      <ImagePlus className="h-6 w-6 text-blue-600" />
                    )}
                    <p className="mt-2 text-xs font-semibold text-slate-800">
                      {uploadingShot
                        ? 'Uploading screenshot...'
                        : 'Click to upload, drag & drop, or paste (Ctrl+V) a screenshot'}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                      Supports PNG, JPG, JPEG, WEBP (max 25MB)
                    </p>
                  </div>
                </div>

                {screenshots.length > 0 && (
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                    {screenshots.map((shot, idx) => {
                      const imgKey = `${shot.id ?? shot.url}-${idx}`;
                      const isBroken = Boolean(brokenImages[imgKey]);
                      return (
                        <div
                          key={imgKey}
                          className="group relative overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xs"
                        >
                          <button
                            type="button"
                            onClick={() => setPreviewShot(shot)}
                            className="block w-full text-left"
                          >
                            <div className="flex h-28 w-full items-center justify-center overflow-hidden bg-slate-100">
                              {!isBroken ? (
                                <img
                                  src={shot.url}
                                  alt={shot.caption}
                                  onError={() =>
                                    setBrokenImages((prev) => ({
                                      ...prev,
                                      [imgKey]: true,
                                    }))
                                  }
                                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                />
                              ) : (
                                <div className="flex flex-col items-center gap-1 text-slate-400">
                                  <ImageIcon className="h-6 w-6" />
                                  <span className="text-[10px]">Preview image</span>
                                </div>
                              )}
                            </div>
                            <div className="flex items-center justify-between gap-2 px-3 py-2">
                              <span className="truncate text-xs font-semibold text-slate-800">
                                {shot.caption}
                              </span>
                              <ExternalLink className="h-3 w-3 shrink-0 text-slate-400" />
                            </div>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleRemoveScreenshot(shot, idx)}
                            aria-label={`Remove ${shot.caption}`}
                            className="absolute right-2 top-2 rounded-lg bg-white/90 p-1.5 text-slate-600 shadow-xs transition hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Optional Image URL fallback */}
                <div className="flex flex-col gap-2 pt-1 sm:flex-row">
                  <input
                    type="url"
                    value={newShotUrl}
                    onChange={(e) => setNewShotUrl(e.target.value)}
                    placeholder="Or paste an optional image URL (https://...)"
                    className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <button
                    type="button"
                    onClick={handleAddScreenshotUrl}
                    className="inline-flex shrink-0 items-center justify-center gap-1 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add URL</span>
                  </button>
                </div>
              </div>

              {/* 4. Meeting Summary / Takeaways */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="workspace-summary"
                    className="text-xs font-bold uppercase tracking-wider text-slate-600"
                  >
                    Meeting Summary &amp; Takeaways
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {summaryNotes.length}/2000
                  </span>
                </div>
                <textarea
                  id="workspace-summary"
                  rows={4}
                  maxLength={2000}
                  value={summaryNotes}
                  onChange={(e) => setSummaryNotes(e.target.value)}
                  placeholder="Capture key interview feedback, action items, next-round recommendations..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {/* Save Workspace Button */}
              <div className="flex justify-end border-t border-slate-100 pt-4">
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveWorkspace()}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-blue-600 focus:ring-offset-2 disabled:opacity-60"
                >
                  {saving ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      <span>Saving Workspace...</span>
                    </>
                  ) : (
                    <>
                      <Save className="h-4 w-4" />
                      <span>Save Workspace</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
