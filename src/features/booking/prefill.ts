/**
 * "Book again" values carried in the booking URL (FR-BOOK-007): local start time and duration in
 * minutes, guests and private use. Nothing is booked until the tenant confirms.
 */
export type BookingPrefill = { start: number; minutes: number; guests: number; private: boolean };

const MINUTES_PER_DAY = 24 * 60;

function wholeNumber(value: unknown, min: number, max: number): number | null {
  const n = typeof value === 'string' && /^\d+$/.test(value) ? Number(value) : value;
  return typeof n === 'number' && Number.isInteger(n) && n >= min && n <= max ? n : null;
}

/** All four values, or none: a partial or invalid prefill is ignored. */
export function parseBookingPrefill(search: Record<string, unknown>): Partial<BookingPrefill> {
  const start = wholeNumber(search.start, 0, MINUTES_PER_DAY - 1);
  const minutes = wholeNumber(search.minutes, 1, MINUTES_PER_DAY);
  const guests = wholeNumber(search.guests, 0, 99);
  if (start === null || minutes === null || guests === null) return {};
  return { start, minutes, guests, private: search.private === true || search.private === 'true' };
}

export function completePrefill(search: Partial<BookingPrefill>): BookingPrefill | null {
  const { start, minutes, guests } = search;
  return start === undefined || minutes === undefined || guests === undefined
    ? null
    : { start, minutes, guests, private: search.private ?? false };
}
