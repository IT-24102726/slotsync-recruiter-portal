export type BookingType = 'INTERVIEW' | 'MEETING';

export type MeetingPlatform =
  | 'ZOOM'
  | 'GOOGLE_MEET'
  | 'MS_TEAMS'
  | 'IN_PERSON'
  | 'OTHER';

export interface TimeSlot {
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
}

export interface Booking {
  id: number;
  title: string;
  type: BookingType;
  bookingDate: string; // YYYY-MM-DD
  startTime: string;   // HH:mm
  endTime: string;     // HH:mm
  meetingPlatform: MeetingPlatform | null;
  meetingUrl: string | null;
  attendeeName: string | null;
  notes: string | null;
  createdAt: string;
  completed: boolean;
  recordingUrl: string | null;
  docLinksJson: string | null;
  screenshotUrlsJson: string | null;
  summaryNotes: string | null;
}

export interface DocLinkItem {
  id?: string;
  title: string;
  url?: string;
  isFile?: boolean;
}

export interface ScreenshotItem {
  id?: string;
  caption: string;
  url: string;
}

export interface UpdateArtifactsPayload {
  recordingUrl: string | null;
  docLinksJson: string | null;
  screenshotUrlsJson: string | null;
  summaryNotes: string | null;
}

export interface CreateBookingPayload {
  title: string;
  type: BookingType;
  bookingDate: string;
  startTime: string;
  endTime: string;
  meetingPlatform: MeetingPlatform | null;
  meetingUrl: string | null;
  attendeeName: string | null;
  notes: string | null;
}

export interface ApiErrorPayload {
  status: number;
  error: string;
  message: string;
  fieldErrors?: Record<string, string>;
  suggestedSlots?: TimeSlot[];
}
