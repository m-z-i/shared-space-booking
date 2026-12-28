import { describe, expect, it } from 'vitest';
import {
  calendarUid,
  googleCalendarUrl,
  icsFile,
  parseReservationsSearch,
  pastState,
  rebookShortcuts,
  splitReservations,
  type MyReservation,
} from './model';

// Tuesday 2026-12-22, 15:12 in Budapest (UTC+1).
const NOW = new Date('2026-12-22T14:12:00Z');

let seq = 0;
function reservation(start: string, end: string, changes: Partial<MyReservation> = {}): MyReservation {
  seq += 1;
  return {
    id: `r-${seq}`,
    resourceId: 'gym',
    start: new Date(start),
    end: new Date(end),
    partySize: 1,
    exclusive: false,
    status: 'booked',
    ...changes,
  };
}

describe('splitReservations', () => {
  it('[FR-BOOK-003] separates running, upcoming and the past 30 days', () => {
    const running = reservation('2026-12-22T14:00:00Z', '2026-12-22T15:00:00Z', { status: 'checked_in' });
    const later = reservation('2026-12-24T09:00:00Z', '2026-12-24T10:00:00Z');
    const soon = reservation('2026-12-22T16:00:00Z', '2026-12-22T17:00:00Z');
    const done = reservation('2026-12-20T09:00:00Z', '2026-12-20T10:00:00Z', { status: 'completed' });
    const lapsed = reservation('2026-12-21T09:00:00Z', '2026-12-21T10:00:00Z');
    const cancelled = reservation('2026-12-23T09:00:00Z', '2026-12-23T10:00:00Z', { status: 'cancelled' });
    const old = reservation('2026-11-01T09:00:00Z', '2026-11-01T10:00:00Z', { status: 'completed' });

    const result = splitReservations([later, done, running, soon, lapsed, cancelled, old], NOW);

    expect(result.running).toEqual([running]);
    expect(result.upcoming).toEqual([soon, later]);
    expect(result.past).toEqual([cancelled, lapsed, done]);
  });

  it('[FR-BOOK-003] a past reservation is completed unless cancelled', () => {
    expect(pastState({ status: 'booked' })).toBe('completed');
    expect(pastState({ status: 'checked_in' })).toBe('completed');
    expect(pastState({ status: 'cancelled' })).toBe('cancelled');
  });
});

describe('calendar export', () => {
  const event = {
    uid: calendarUid('6f1c2d3e-0000-4000-8000-000000000001'),
    title: 'Sauna; private, for "two"',
    start: new Date('2026-12-24T16:00:00Z'),
    end: new Date('2026-12-24T17:30:00Z'),
  };

  it('[FR-BOOK-006] the Google Calendar link pre-fills title, times and the Budapest timezone', () => {
    const url = new URL(googleCalendarUrl(event));
    expect(url.origin).toBe('https://calendar.google.com');
    expect(url.searchParams.get('action')).toBe('TEMPLATE');
    expect(url.searchParams.get('text')).toBe(event.title);
    expect(url.searchParams.get('dates')).toBe('20261224T160000Z/20261224T173000Z');
    expect(url.searchParams.get('ctz')).toBe('Europe/Budapest');
  });

  it('[FR-BOOK-006] the .ics file is valid RFC 5545 with a stable UID per reservation', () => {
    const ics = icsFile(event, NOW);
    const lines = ics.split('\r\n');

    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('VERSION:2.0');
    expect(lines).toContain('UID:6f1c2d3e-0000-4000-8000-000000000001@shared-space-booking');
    expect(lines).toContain('DTSTAMP:20261222T141200Z');
    expect(lines).toContain('DTSTART:20261224T160000Z');
    expect(lines).toContain('DTEND:20261224T173000Z');
    expect(lines).toContain('SUMMARY:Sauna\\; private\\, for "two"');
    expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
    // Same reservation, later export: same UID so calendars update the event (FR-BOOK-005).
    expect(icsFile({ ...event, end: new Date('2026-12-24T18:00:00Z') }, new Date())).toContain(`UID:${event.uid}`);
  });

  it('[FR-BOOK-005] a changed reservation exports the same UID with its higher SEQUENCE', () => {
    expect(icsFile(event, NOW).split('\r\n')).toContain('SEQUENCE:0');
    const changed = icsFile({ ...event, end: new Date('2026-12-24T18:00:00Z'), sequence: 2 }, NOW).split('\r\n');
    expect(changed).toContain(`UID:${event.uid}`);
    expect(changed).toContain('SEQUENCE:2');
  });

  it('[FR-BOOK-006] long lines are folded at 75 octets', () => {
    const ics = icsFile({ ...event, title: 'Közös pihenőszoba '.repeat(8) }, NOW);
    const encoder = new TextEncoder();
    for (const line of ics.split('\r\n')) expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    expect(ics).toContain('\r\n ');
  });

  it('[FR-BOOK-006] exports contain only the reservation itself', () => {
    const ics = icsFile(event, NOW);
    expect(ics).not.toMatch(/ATTENDEE|ORGANIZER|@example\.com/);
  });
});

describe('rebookShortcuts', () => {
  const active = new Set(['gym', 'sauna']);

  it('[FR-BOOK-007] builds the most frequent own bookings: resource, time of day, duration, party', () => {
    const list = [
      reservation('2026-12-01T17:00:00Z', '2026-12-01T18:00:00Z', { partySize: 2, status: 'completed' }),
      reservation('2026-12-08T17:00:00Z', '2026-12-08T18:00:00Z', { partySize: 2, status: 'completed' }),
      reservation('2026-12-10T08:00:00Z', '2026-12-10T08:30:00Z', { resourceId: 'sauna', exclusive: true }),
    ];

    expect(rebookShortcuts(list, active)).toEqual([
      { resourceId: 'gym', startMinutes: 18 * 60, durationMinutes: 60, partySize: 2, exclusive: false, count: 2 },
      { resourceId: 'sauna', startMinutes: 9 * 60, durationMinutes: 30, partySize: 1, exclusive: true, count: 1 },
    ]);
  });

  it('[FR-BOOK-007] skips cancelled reservations and inactive resources', () => {
    const list = [
      reservation('2026-12-01T17:00:00Z', '2026-12-01T18:00:00Z', { status: 'cancelled' }),
      reservation('2026-12-02T17:00:00Z', '2026-12-02T18:00:00Z', { resourceId: 'bbq' }),
    ];
    expect(rebookShortcuts(list, active)).toEqual([]);
  });

  it('[FR-BOOK-007] shows at most the limit, most recent first among equals', () => {
    const list = [
      reservation('2026-12-01T07:00:00Z', '2026-12-01T08:00:00Z'),
      reservation('2026-12-03T08:00:00Z', '2026-12-03T09:00:00Z'),
      reservation('2026-12-02T09:00:00Z', '2026-12-02T10:00:00Z'),
    ];
    expect(rebookShortcuts(list, active, 2).map((s) => s.startMinutes)).toEqual([9 * 60, 10 * 60]);
  });
});

describe('notification links', () => {
  it('[FR-PWA-004] [FR-NOTIF-008] keeps only UUIDs of the reservation or offer to highlight', () => {
    const id = '20000000-0000-4000-8000-000000000001';
    expect(parseReservationsSearch({ highlight: id, offer: id, checkin: id })).toEqual({
      highlight: id,
      offer: id,
      checkin: id,
    });
    expect(parseReservationsSearch({ highlight: '<script>', offer: 7 })).toEqual({});
  });
});
