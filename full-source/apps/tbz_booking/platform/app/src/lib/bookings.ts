// "My bookings": confirmed bookings saved on this device (T-032). Serialisation lives in @tbz/shared (bookings.ts).
import { useCallback, useEffect, useState } from 'react';
import { BOOKINGS_KEY, parseBookings, serializeBookings, upsertBooking, type SavedBooking } from '@tbz/shared';
import { getItem, setItem } from './storage';

export async function loadBookings(): Promise<SavedBooking[]> {
  return parseBookings(await getItem(BOOKINGS_KEY));
}

/** Saves (or replaces) a booking. Resolves false when the device would not store it. */
export async function saveBooking(booking: SavedBooking): Promise<boolean> {
  return setItem(BOOKINGS_KEY, serializeBookings(upsertBooking(await loadBookings(), booking)));
}

export async function findBooking(reference: string): Promise<SavedBooking | null> {
  return (await loadBookings()).find((b) => b.reference === reference) ?? null;
}

/** Saved bookings; null while loading. */
export function useSavedBookings(): SavedBooking[] | null {
  const [bookings, setBookings] = useState<SavedBooking[] | null>(null);
  useEffect(() => {
    let live = true;
    loadBookings().then((b) => { if (live) setBookings(b); });
    return () => { live = false; };
  }, []);
  return bookings;
}
