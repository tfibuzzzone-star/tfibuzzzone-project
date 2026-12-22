// Bookings saved on the customer's device ("My bookings", T-032).
// The app stores the list as one JSON string (web: localStorage, native: AsyncStorage) under BOOKINGS_KEY.
// Everything a ticket needs is stored, so a saved ticket opens without the API (offline).

export interface SavedBooking {
  reference: string;
  showId: string;
  title: string;
  titleTe?: string;
  theatre: string;
  screen: string;
  /** Show start, ISO 8601. */
  startsAt: string;
  seats: string[];
  total: number;
  /** When the booking was confirmed, ISO 8601. */
  createdAt: string;
}

export const BOOKINGS_KEY = 'tbz.bookings.v1';
/** Oldest bookings beyond this many are dropped so device storage stays small. */
export const MAX_SAVED_BOOKINGS = 50;
/** A show counts as upcoming until this long after it starts (it may still be running). */
export const SHOW_LENGTH_MS = 3 * 60 * 60 * 1000;

/** Text encoded in the ticket's QR code. */
export const ticketQrPayload = (reference: string) => `TBZ:${reference}`;

const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const isDate = (v: unknown): v is string => isText(v) && !Number.isNaN(Date.parse(v));

/** Returns a clean SavedBooking, or null when a required field is missing or has the wrong type. */
export function normaliseBooking(v: unknown): SavedBooking | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!isText(o.reference) || !isText(o.showId) || !isText(o.title) || !isText(o.theatre) || !isText(o.screen)) return null;
  if (!isDate(o.startsAt) || !isDate(o.createdAt)) return null;
  if (!Array.isArray(o.seats) || !o.seats.length || !o.seats.every(isText)) return null;
  if (typeof o.total !== 'number' || !Number.isFinite(o.total) || o.total < 0) return null;
  return {
    reference: o.reference, showId: o.showId, title: o.title, ...(isText(o.titleTe) ? { titleTe: o.titleTe } : {}),
    theatre: o.theatre, screen: o.screen, startsAt: o.startsAt, seats: [...o.seats], total: o.total, createdAt: o.createdAt,
  };
}

/** Stored form: a versioned JSON envelope. */
export function serializeBookings(list: SavedBooking[]): string {
  return JSON.stringify({ v: 1, bookings: list });
}

/** Reads the stored form. Never throws: missing, corrupt or foreign data gives [], bad entries are skipped. */
export function parseBookings(raw: string | null | undefined): SavedBooking[] {
  if (!raw) return [];
  let data: unknown;
  try { data = JSON.parse(raw); } catch { return []; }
  const list = Array.isArray(data) ? data : (data && typeof data === 'object' && (data as { v?: unknown }).v === 1 ? (data as { bookings?: unknown }).bookings : null);
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: SavedBooking[] = [];
  for (const item of list) {
    const b = normaliseBooking(item);
    if (b && !seen.has(b.reference)) { seen.add(b.reference); out.push(b); }
  }
  return out;
}

/** Adds or replaces a booking (same reference), newest first, capped at MAX_SAVED_BOOKINGS. */
export function upsertBooking(list: SavedBooking[], booking: SavedBooking): SavedBooking[] {
  const rest = list.filter((b) => b.reference !== booking.reference);
  return [booking, ...rest]
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt))
    .slice(0, MAX_SAVED_BOOKINGS);
}

/** Upcoming shows (soonest first) and past shows (most recent first). */
export function splitBookings(list: SavedBooking[], now: number = Date.now()): { upcoming: SavedBooking[]; past: SavedBooking[] } {
  const start = (b: SavedBooking) => Date.parse(b.startsAt);
  const upcoming = list.filter((b) => start(b) + SHOW_LENGTH_MS > now).sort((a, b) => start(a) - start(b));
  const past = list.filter((b) => start(b) + SHOW_LENGTH_MS <= now).sort((a, b) => start(b) - start(a));
  return { upcoming, past };
}
