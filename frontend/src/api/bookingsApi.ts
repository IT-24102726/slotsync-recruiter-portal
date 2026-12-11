import {
  ApiErrorPayload,
  Booking,
  CreateBookingPayload,
  TimeSlot,
  UpdateArtifactsPayload,
} from '../types/booking';

export const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL || 'http://localhost:8080'
).replace(/\/+$/, '');

export class BookingApiError extends Error {
  public readonly status: number;
  public readonly payload: ApiErrorPayload;

  constructor(status: number, payload: ApiErrorPayload) {
    super(payload.message || payload.error || `Server returned HTTP ${status}`);
    this.name = 'BookingApiError';
    this.status = status;
    this.payload = payload;
  }
}

async function parseErrorResponse(res: Response): Promise<BookingApiError> {
  try {
    const data = (await res.json()) as ApiErrorPayload;
    return new BookingApiError(res.status, data);
  } catch {
    return new BookingApiError(res.status, {
      status: res.status,
      error: res.statusText || 'Error',
      message: `Server returned HTTP ${res.status}`,
    });
  }
}

export async function fetchBookingsByDate(dateIso: string): Promise<Booking[]> {
  const url = `${API_BASE_URL}/api/bookings?date=${encodeURIComponent(dateIso)}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking[];
}

export async function fetchAllBookings(): Promise<Booking[]> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/all`);
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking[];
}

export async function createBooking(payload: CreateBookingPayload): Promise<Booking> {
  const res = await fetch(`${API_BASE_URL}/api/bookings`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking;
}

export async function deleteBooking(id: number): Promise<void> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/${id}`, {
    method: 'DELETE',
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
}

export async function toggleBookingCompletion(id: number): Promise<Booking> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/${id}/complete`, {
    method: 'PATCH',
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking;
}

export async function updateBookingArtifacts(
  id: number,
  payload: UpdateArtifactsPayload
): Promise<Booking> {
  const res = await fetch(`${API_BASE_URL}/api/bookings/${id}/artifacts`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking;
}

export async function uploadBookingDocument(
  id: number,
  file: File,
  title?: string
): Promise<Booking> {
  const formData = new FormData();
  formData.append('file', file);
  if (title && title.trim()) {
    formData.append('title', title.trim());
  }
  const res = await fetch(`${API_BASE_URL}/api/bookings/${id}/documents`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking;
}

export async function deleteBookingDocument(
  id: number,
  itemId: string
): Promise<Booking> {
  const res = await fetch(
    `${API_BASE_URL}/api/bookings/${id}/documents/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking;
}

export async function uploadBookingScreenshot(
  id: number,
  file: File,
  caption?: string
): Promise<Booking> {
  const formData = new FormData();
  formData.append('file', file);
  if (caption && caption.trim()) {
    formData.append('caption', caption.trim());
  }
  const res = await fetch(`${API_BASE_URL}/api/bookings/${id}/screenshots`, {
    method: 'POST',
    body: formData,
  });
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking;
}

export async function deleteBookingScreenshot(
  id: number,
  itemId: string
): Promise<Booking> {
  const res = await fetch(
    `${API_BASE_URL}/api/bookings/${id}/screenshots/${encodeURIComponent(itemId)}`,
    { method: 'DELETE' }
  );
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  return (await res.json()) as Booking;
}

export async function fetchNextAvailableSlot(
  dateIso: string,
  durationMinutes = 30
): Promise<TimeSlot | null> {
  const url = `${API_BASE_URL}/api/bookings/next-slot?date=${encodeURIComponent(dateIso)}&durationMinutes=${durationMinutes}`;
  const res = await fetch(url);
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const text = await res.text();
  if (!text || text.trim() === 'null') {
    return null;
  }
  return JSON.parse(text) as TimeSlot;
}
