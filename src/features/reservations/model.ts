import { localDay, minutesIntoDay, complexTimezone } from '@/lib/datetime';

export type ReservationStatus = 'booked' | 'checked_in' | 'completed' | 'cancelled';

/** One of the user's own reservations (FR-BOOK-003). */
export type MyReservation = {
  id: string;
  resourceId: string;
  start: Date;
  end: Date;
  partySize: number;
  exclusive: boolean;
  status: ReservationStatus;
  /** Set once the tenant checked in (FR-CHK-002). */
  checkedInAt?: Date | null;
  /** iCalendar SEQUENCE: +1 on every modify or extend (FR-BOOK-006). */
  calendarSequence?: number;
};

export const PAST_DAYS = 30;
const DAY = 24 * 60 * 60 * 1000;

const isActive = (r: MyReservation, now: Date) => (r.status === 'booked' || r.status === 'checked_in') && r.end > now;

/** Running, upcoming (soonest first) and the past 30 days (latest first). */
export function splitReservations(list: readonly MyReservation[], now: Date) {
  const active = list.filter((r) => isActive(r, now)).sort((a, b) => a.start.getTime() - b.start.getTime());
  const pastFrom = now.getTime() - PAST_DAYS * DAY;
  return {
    running: active.filter((r) => r.start <= now),
    upcoming: active.filter((r) => r.start > now),
    past: list
      .filter(
        (r) =>
          !isActive(r, now) && r.end.getTime() > pastFrom && (r.status !== 'cancelled' || r.start.getTime() > pastFrom),
      )
      .sort((a, b) => b.start.getTime() - a.start.getTime()),
  };
}

/** A past reservation is completed unless it was cancelled; the database completes them on a schedule. */
export function pastState(reservation: Pick<MyReservation, 'status'>): 'completed' | 'cancelled' {
  return reservation.status === 'cancelled' ? 'cancelled' : 'completed';
}

// --- Calendar export (FR-BOOK-006) ---------------------------------------------------------------

/** `sequence`: RFC 5545 SEQUENCE, raised by every change of the period (default 0). */
export type CalendarEvent = { uid: string; title: string; start: Date; end: Date; sequence?: number };

/** `20261222T160000Z` */
function utcStamp(date: Date): string {
  return date
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** Google Calendar "create event" link, shown in the complex timezone. */
export function googleCalendarUrl(event: Omit<CalendarEvent, 'uid'>): string {
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${utcStamp(event.start)}/${utcStamp(event.end)}`,
    ctz: complexTimezone(),
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** RFC 5545 TEXT escaping. */
function escapeText(value: string): string {
  return value.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
}

/** RFC 5545 line folding: at most 75 octets per line, continuation lines start with a space. */
function fold(line: string): string {
  const encoder = new TextEncoder();
  const parts: string[] = [];
  let current = '';
  for (const char of line) {
    const limit = parts.length === 0 ? 75 : 74;
    if (encoder.encode(current + char).length > limit) {
      parts.push(current);
      current = char;
    } else {
      current += char;
    }
  }
  parts.push(current);
  return parts.join('\r\n ');
}

/**
 * iCalendar file for Apple Calendar and other apps. The UID is stable per reservation and the
 * SEQUENCE grows with every change, so a modified or extended reservation updates the same event
 * (FR-BOOK-005, FR-BOOK-010). Contains only the user's own data.
 */
export function icsFile(event: CalendarEvent, now: Date, reminderMinutes = 30): string {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//shared-space-booking//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.uid}`,
    `SEQUENCE:${event.sequence ?? 0}`,
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${utcStamp(event.start)}`,
    `DTEND:${utcStamp(event.end)}`,
    `SUMMARY:${escapeText(event.title)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    `DESCRIPTION:${escapeText(event.title)}`,
    `TRIGGER:-PT${reminderMinutes}M`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

export const calendarUid = (reservationId: string) => `${reservationId}@shared-space-booking`;

// --- Book again (FR-BOOK-007) --------------------------------------------------------------------

export type RebookShortcut = {
  resourceId: string;
  /** Local start time, minutes after midnight. */
  startMinutes: number;
  durationMinutes: number;
  partySize: number;
  exclusive: boolean;
  count: number;
};

/**
 * The tenant's most frequent own bookings (resource, local start time, duration, party), most
 * frequent first, then most recent. Cancelled reservations and inactive resources are skipped.
 */
export function rebookShortcuts(
  reservations: readonly MyReservation[],
  activeResourceIds: ReadonlySet<string>,
  limit = 3,
): RebookShortcut[] {
  const groups = new Map<string, RebookShortcut & { latest: number }>();
  for (const r of reservations) {
    if (r.status === 'cancelled' || !activeResourceIds.has(r.resourceId)) continue;
    const startMinutes = minutesIntoDay(r.start, localDay(r.start));
    const durationMinutes = Math.round((r.end.getTime() - r.start.getTime()) / 60000);
    const key = [r.resourceId, startMinutes, durationMinutes, r.partySize, r.exclusive].join('|');
    const group = groups.get(key);
    if (group) {
      group.count += 1;
      group.latest = Math.max(group.latest, r.start.getTime());
    } else {
      groups.set(key, {
        resourceId: r.resourceId,
        startMinutes,
        durationMinutes,
        partySize: r.partySize,
        exclusive: r.exclusive,
        count: 1,
        latest: r.start.getTime(),
      });
    }
  }
  return [...groups.values()]
    .sort((a, b) => b.count - a.count || b.latest - a.latest)
    .slice(0, limit)
    .map(({ resourceId, startMinutes, durationMinutes, partySize, exclusive, count }) => ({
      resourceId,
      startMinutes,
      durationMinutes,
      partySize,
      exclusive,
      count,
    }));
}

export type ReservationsSearch = { checkin?: string; highlight?: string; offer?: string };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const uuidOrUndefined = (value: unknown) => (typeof value === 'string' && UUID.test(value) ? value : undefined);

/**
 * Search of "My reservations" (FR-PWA-004): `checkin` from the "Check in" action, `highlight` for the
 * reservation and `offer` for the waitlist offer a tapped notification is about. Only UUIDs pass.
 */
export function parseReservationsSearch(search: Record<string, unknown>): ReservationsSearch {
  const checkin = uuidOrUndefined(search.checkin);
  const highlight = uuidOrUndefined(search.highlight);
  const offer = uuidOrUndefined(search.offer);
  return { ...(checkin ? { checkin } : {}), ...(highlight ? { highlight } : {}), ...(offer ? { offer } : {}) };
}
