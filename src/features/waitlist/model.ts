import {
  pickerEarliestStart,
  type BookingResource,
  type BookingSettings,
  type Segment,
} from '@/features/booking/model';

/** An own waitlist entry that is still open (FR-BOOK-008). */
export type WaitlistEntry = {
  id: string;
  resourceId: string;
  start: Date;
  end: Date;
  partySize: number;
  exclusive: boolean;
  status: 'waiting' | 'offered';
  /** Deadline of an open offer (BR-018: default 30 min, at the latest the requested start). */
  offerExpiresAt: Date | null;
  queueNo: number;
};

const MINUTE = 60_000;
const addMinutes = (date: Date, minutes: number) => new Date(date.getTime() + minutes * MINUTE);

/** Open offers (soonest deadline first) and waiting entries (soonest period first). */
export function splitWaitlist(entries: readonly WaitlistEntry[], now: Date) {
  const open = entries.filter((e) => e.start > now);
  return {
    offers: open
      .filter((e) => e.status === 'offered' && e.offerExpiresAt !== null && e.offerExpiresAt > now)
      .sort((a, b) => (a.offerExpiresAt?.getTime() ?? 0) - (b.offerExpiresAt?.getTime() ?? 0)),
    waiting: open.filter((e) => e.status === 'waiting').sort((a, b) => a.start.getTime() - b.start.getTime()),
  };
}

/** Only resources with limited capacity have a waitlist; never the pool (BR-018). */
export function hasWaitlist(resource: Pick<BookingResource, 'booking_mode' | 'capacity'>): boolean {
  return !(resource.booking_mode === 'shared' && resource.capacity === null);
}

/**
 * Start times for joining the waitlist: the step grid of the opening window, from the earliest
 * allowed start, where the minimum duration fits before closing. Taken times are included.
 */
export function waitlistStartOptions(input: {
  resource: BookingResource;
  segments: readonly Segment[];
  settings: BookingSettings;
  now: Date;
}): Date[] {
  const { resource, segments, settings, now } = input;
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last) return [];
  const earliest = pickerEarliestStart(resource, now);
  const options: Date[] = [];
  for (let t = first.start; addMinutes(t, resource.min_minutes) <= last.end; t = addMinutes(t, settings.stepMinutes)) {
    if (t >= earliest) options.push(t);
  }
  return options;
}

/** End times from `start`: min…max duration on the step grid, before closing (BR-002, BR-004). */
export function waitlistEndOptions(input: {
  resource: BookingResource;
  segments: readonly Segment[];
  settings: BookingSettings;
  start: Date;
}): Date[] {
  const { resource, segments, settings, start } = input;
  const closing = segments.at(-1)?.end;
  if (!closing) return [];
  const options: Date[] = [];
  for (let m = resource.min_minutes; m <= resource.max_minutes; m += settings.stepMinutes) {
    const end = addMinutes(start, m);
    if (end > closing) break;
    options.push(end);
  }
  return options;
}
