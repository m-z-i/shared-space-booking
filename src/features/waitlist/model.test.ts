import { describe, expect, it } from 'vitest';
import { daySegments, type BookingResource } from '@/features/booking/model';
import { zonedDate } from '@/lib/datetime';
import { hasWaitlist, splitWaitlist, waitlistEndOptions, waitlistStartOptions, type WaitlistEntry } from './model';

const DAY = '2026-12-22';
const at = (time: string) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return zonedDate(DAY, h * 60 + m);
};
const NOW = at('15:12');
const settings = { stepMinutes: 5, graceMinutes: 10, maxFutureBookings: 3 };
const bike: BookingResource = {
  id: 'bike',
  booking_mode: 'exclusive',
  capacity: 1,
  min_minutes: 10,
  max_minutes: 30,
  advance_days: 14,
  lead_minutes: 0,
  season_start: null,
  season_end: null,
};
const taken = {
  kind: 'reservation' as const,
  resourceId: 'bike',
  start: at('16:00'),
  end: at('17:00'),
  reservationId: 'x',
  isOwn: false,
  exclusive: true,
  partySize: 1,
  checkedIn: false,
  owner: { apartmentCode: null, fullName: null, phone: null, email: null },
  reason: null,
};
const segments = daySegments(bike, { start: at('06:00'), end: at('22:00') }, [taken]);

const entry = (changes: Partial<WaitlistEntry>): WaitlistEntry => ({
  id: 'w',
  resourceId: 'bike',
  start: at('18:00'),
  end: at('19:00'),
  partySize: 1,
  exclusive: true,
  status: 'waiting',
  offerExpiresAt: null,
  queueNo: 1,
  ...changes,
});

describe('waitlist model', () => {
  it('[BR-018] only resources with limited capacity have a waitlist', () => {
    expect(hasWaitlist(bike)).toBe(true);
    expect(hasWaitlist({ booking_mode: 'shared', capacity: 5 })).toBe(true);
    expect(hasWaitlist({ booking_mode: 'shared', capacity: null })).toBe(false);
  });

  it('[FR-BOOK-008] [FR-BOOK-001] taken times can be chosen to wait for, within the opening hours and durations, none before now', () => {
    const starts = waitlistStartOptions({ resource: bike, segments, settings, now: NOW });
    expect(starts[0]).toEqual(at('15:15'));
    expect(starts).toContainEqual(at('16:00'));
    expect(starts.at(-1)).toEqual(at('21:50'));

    const ends = waitlistEndOptions({ resource: bike, segments, settings, start: at('16:00') });
    expect(ends[0]).toEqual(at('16:10'));
    expect(ends.at(-1)).toEqual(at('16:30'));
    expect(waitlistEndOptions({ resource: bike, segments, settings, start: at('21:45') }).at(-1)).toEqual(at('22:00'));
  });

  it('[FR-BOOK-008] splits open offers from waiting entries and drops past periods', () => {
    const offer = entry({ id: 'o', status: 'offered', offerExpiresAt: at('15:40') });
    const expired = entry({ id: 'e', status: 'offered', offerExpiresAt: at('15:00') });
    const later = entry({ id: 'l', start: at('20:00'), end: at('20:30') });
    const soon = entry({ id: 's', start: at('17:00'), end: at('17:30') });
    const past = entry({ id: 'p', start: at('14:00'), end: at('14:30') });

    expect(splitWaitlist([later, offer, expired, soon, past], NOW)).toEqual({
      offers: [offer],
      waiting: [soon, later],
    });
  });
});
