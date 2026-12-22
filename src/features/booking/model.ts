import type { Resource } from '@/features/resources/model';
import { addDays, isoWeekday, zonedDate } from '@/lib/datetime';

/**
 * Availability maths for the home screen and the booking form (FR-BOOK-001, FR-BOOK-002).
 * It only decides what to offer; `create_reservation()` checks every rule again (ADR-0006).
 */

export type OccupancyKind = 'reservation' | 'maintenance' | 'cleaning';

/** One row of `get_occupancy()`; owner details follow the owner's visibility (FR-PROF-005). */
export type OccupancyEntry = {
  kind: OccupancyKind;
  resourceId: string;
  start: Date;
  end: Date;
  reservationId: string | null;
  isOwn: boolean;
  exclusive: boolean;
  partySize: number;
  checkedIn: boolean;
  owner: { apartmentCode: string | null; fullName: string | null; phone: string | null; email: string | null };
  reason: string | null;
};

export type OpeningHours = { resourceId: string; isoWeekday: number; opensMinutes: number; closesMinutes: number };

export type BookingSettings = { stepMinutes: number; graceMinutes: number };

export type BookingResource = Pick<
  Resource,
  | 'id'
  | 'booking_mode'
  | 'capacity'
  | 'min_minutes'
  | 'max_minutes'
  | 'advance_days'
  | 'lead_minutes'
  | 'season_start'
  | 'season_end'
>;

export type Window = { start: Date; end: Date };

const MINUTE = 60_000;
const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * MINUTE);

/** Places of a resource: exclusive = 1, unlimited (pool) = Infinity (BR-014). */
export function capacityOf(resource: Pick<BookingResource, 'booking_mode' | 'capacity'>): number {
  if (resource.booking_mode === 'exclusive') return 1;
  return resource.capacity ?? Number.POSITIVE_INFINITY;
}

/** Places a booking takes: all of them when exclusive, otherwise the party size (BR-014, BR-017). */
export function placesNeeded(
  resource: Pick<BookingResource, 'booking_mode' | 'capacity'>,
  exclusive: boolean,
  partySize: number,
): number {
  return exclusive ? capacityOf(resource) : partySize;
}

/** BR-020: season by day and month, both days included, may span the turn of the year. */
export function inSeason(resource: Pick<BookingResource, 'season_start' | 'season_end'>, day: string): boolean {
  const { season_start: from, season_end: to } = resource;
  if (!from || !to) return true;
  const monthDay = day.slice(5);
  return from <= to ? monthDay >= from && monthDay <= to : monthDay >= from || monthDay <= to;
}

/** BR-005: the last local day a booking may start on. */
export function lastBookableDay(resource: Pick<BookingResource, 'advance_days'>, today: string): string {
  return addDays(today, resource.advance_days);
}

/** BR-004: opening hours of `day`, or null when closed that weekday. */
export function openingWindow(resourceId: string, hours: readonly OpeningHours[], day: string): Window | null {
  const weekday = isoWeekday(day);
  const row = hours.find((h) => h.resourceId === resourceId && h.isoWeekday === weekday);
  if (!row) return null;
  return { start: zonedDate(day, row.opensMinutes), end: zonedDate(day, row.closesMinutes) };
}

export type SegmentState = 'free' | 'partial' | 'full' | 'cleaning' | 'maintenance';

export type Segment = {
  start: Date;
  end: Date;
  state: SegmentState;
  /** Places taken; for unlimited resources the number of people. */
  used: number;
  /** Places left (Infinity when unlimited). */
  free: number;
  reservations: OccupancyEntry[];
  reason: string | null;
};

const overlaps = (a: { start: Date; end: Date }, start: Date, end: Date) => a.start < end && a.end > start;

/** Split the opening window into periods of equal occupancy (FR-BOOK-001). */
export function daySegments(
  resource: Pick<BookingResource, 'id' | 'booking_mode' | 'capacity'>,
  window: Window,
  entries: readonly OccupancyEntry[],
): Segment[] {
  const own = entries.filter((e) => e.resourceId === resource.id && overlaps(e, window.start, window.end));
  const capacity = capacityOf(resource);
  const times = new Set<number>([window.start.getTime(), window.end.getTime()]);
  for (const entry of own) {
    times.add(Math.max(entry.start.getTime(), window.start.getTime()));
    times.add(Math.min(entry.end.getTime(), window.end.getTime()));
  }
  const bounds = [...times].sort((a, b) => a - b);

  const segments: Segment[] = [];
  for (let i = 0; i < bounds.length - 1; i++) {
    const start = new Date(bounds[i] ?? 0);
    const end = new Date(bounds[i + 1] ?? 0);
    const covering = own.filter((e) => overlaps(e, start, end));
    const maintenance = covering.find((e) => e.kind === 'maintenance');
    const cleaning = covering.find((e) => e.kind === 'cleaning');
    const reservations = covering.filter((e) => e.kind === 'reservation');
    const used = reservations.reduce((sum, r) => sum + (r.exclusive ? capacity : r.partySize), 0);
    const free = Math.max(capacity - used, 0);
    let state: SegmentState = used === 0 ? 'free' : free === 0 ? 'full' : 'partial';
    if (cleaning) state = 'cleaning';
    if (maintenance) state = 'maintenance';

    const previous = segments.at(-1);
    const sameIds = (a: OccupancyEntry[], b: OccupancyEntry[]) =>
      a.length === b.length && a.every((entry, index) => entry.reservationId === b[index]?.reservationId);
    if (previous?.state === state && previous.used === used && sameIds(previous.reservations, reservations)) {
      previous.end = end;
    } else {
      segments.push({ start, end, state, used, free, reservations, reason: maintenance?.reason ?? null });
    }
  }
  return segments;
}

/** Whether `needed` places are free for the whole period inside the opening window. */
export function fits(segments: readonly Segment[], start: Date, end: Date, needed: number): boolean {
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last || start < first.start || end > last.end || end <= start) return false;
  return segments
    .filter((s) => overlaps(s, start, end))
    .every((s) => (s.state === 'free' || s.state === 'partial') && s.free >= needed);
}

/** BR-003 / BR-019: earliest allowed start right now. */
export function earliestStart(
  resource: Pick<BookingResource, 'lead_minutes'>,
  settings: BookingSettings,
  now: Date,
): Date {
  return resource.lead_minutes > 0 ? addMinutes(now, resource.lead_minutes) : addMinutes(now, -settings.graceMinutes);
}

type OptionInput = {
  resource: BookingResource;
  segments: readonly Segment[];
  settings: BookingSettings;
  now: Date;
  needed: number;
};

/** Start times on the step grid where at least the minimum duration fits (BR-002…BR-020). */
export function startOptions({ resource, segments, settings, now, needed }: OptionInput): Date[] {
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last) return [];
  const earliest = earliestStart(resource, settings, now);
  const options: Date[] = [];
  for (let t = first.start; addMinutes(t, resource.min_minutes) <= last.end; t = addMinutes(t, settings.stepMinutes)) {
    if (t >= earliest && fits(segments, t, addMinutes(t, resource.min_minutes), needed)) options.push(t);
  }
  return options;
}

/** End times from `start`: min…max duration on the step grid while the period stays free (BR-002). */
export function endOptions(
  input: Omit<OptionInput, 'now'> & {
    start: Date;
  },
): Date[] {
  const { resource, segments, settings, start, needed } = input;
  const options: Date[] = [];
  for (let minutes = resource.min_minutes; minutes <= resource.max_minutes; minutes += settings.stepMinutes) {
    const end = addMinutes(start, minutes);
    if (!fits(segments, start, end, needed)) break;
    options.push(end);
  }
  return options;
}

/** Suggested end: one hour, or the longest allowed duration when shorter (10-ui-ux-guidelines). */
export function defaultEnd(ends: readonly Date[], start: Date, preferredMinutes = 60): Date | undefined {
  const preferred = addMinutes(start, preferredMinutes).getTime();
  return [...ends].reverse().find((end) => end.getTime() <= preferred) ?? ends[0];
}

/** End of the free run starting at `start` for `needed` places. */
function freeRunEnd(segments: readonly Segment[], start: Date, needed: number): Date {
  let end = start;
  for (const segment of segments) {
    if (segment.end <= start) continue;
    if ((segment.state !== 'free' && segment.state !== 'partial') || segment.free < needed) break;
    end = segment.end;
  }
  return end;
}

/** The single line on a resource card (FR-BOOK-001, mockup sample-page). */
export type DayStatus =
  | { kind: 'outOfSeason' }
  | { kind: 'notYetBookable'; from: string }
  | { kind: 'closed' }
  | { kind: 'closedNow' }
  | { kind: 'maintenance'; until: Date; reason: string | null }
  | { kind: 'openNow'; people: number }
  | { kind: 'placesNow'; free: number; capacity: number }
  | { kind: 'freeUntil'; time: Date }
  | { kind: 'bookedUntil'; time: Date }
  | { kind: 'cleaningUntil'; time: Date }
  | { kind: 'freeFrom'; time: Date }
  | { kind: 'noFreeTime' };

export type ResourceDay = { window: Window | null; segments: Segment[]; status: DayStatus };

export function resourceDay(input: {
  resource: BookingResource;
  hours: readonly OpeningHours[];
  entries: readonly OccupancyEntry[];
  settings: BookingSettings;
  day: string;
  today: string;
  now: Date;
}): ResourceDay {
  const { resource, hours, entries, settings, day, today, now } = input;
  const window = openingWindow(resource.id, hours, day);
  const segments = window ? daySegments(resource, window, entries) : [];
  const result = (status: DayStatus): ResourceDay => ({ window, segments, status });

  if (!inSeason(resource, day)) return result({ kind: 'outOfSeason' });
  const lastDay = lastBookableDay(resource, today);
  if (day > lastDay) return result({ kind: 'notYetBookable', from: addDays(day, -resource.advance_days) });
  if (!window) return result({ kind: 'closed' });
  if (day === today && now >= window.end) return result({ kind: 'closedNow' });

  const needed = placesNeeded(resource, resource.booking_mode === 'exclusive', 1);
  const starts = startOptions({ resource, segments, settings, now, needed });

  if (day === today && now >= window.start) {
    const current = segments.find((s) => s.start <= now && s.end > now);
    if (current?.state === 'maintenance')
      return result({ kind: 'maintenance', until: current.end, reason: current.reason });
    const firstStart = starts[0];
    if (firstStart && firstStart <= now) {
      if (resource.booking_mode === 'shared' && resource.capacity === null)
        return result({ kind: 'openNow', people: current?.used ?? 0 });
      if (resource.booking_mode !== 'exclusive' && current)
        return result({ kind: 'placesNow', free: current.free, capacity: capacityOf(resource) });
      return result({ kind: 'freeUntil', time: freeRunEnd(segments, firstStart, needed) });
    }
    if (current?.state === 'cleaning') return result({ kind: 'cleaningUntil', time: current.end });
    if (current?.state === 'full') return result({ kind: 'bookedUntil', time: current.end });
  }

  const firstStart = starts[0];
  return result(firstStart ? { kind: 'freeFrom', time: firstStart } : { kind: 'noFreeTime' });
}

/** Common hour axis for the day bars: earliest opening to latest closing, whole hours. */
export function dayAxis(windows: readonly (Window | null)[], day: string): { from: number; to: number } {
  const open = windows.filter((w): w is Window => w !== null);
  if (open.length === 0) return { from: 6 * 60, to: 22 * 60 };
  const midnight = zonedDate(day, 0).getTime();
  const from = Math.min(...open.map((w) => (w.start.getTime() - midnight) / MINUTE));
  const to = Math.max(...open.map((w) => (w.end.getTime() - midnight) / MINUTE));
  return { from: Math.floor(from / 60) * 60, to: Math.ceil(to / 60) * 60 };
}
