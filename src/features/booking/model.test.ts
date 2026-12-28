import { describe, expect, it } from 'vitest';
import { zonedDate } from '@/lib/datetime';
import {
  barReservations,
  checkQuickStart,
  daySegments,
  durationOptions,
  extendOptions,
  firstBlocked,
  quickStartOffered,
  quickStartTime,
  axisTicks,
  dayAxis,
  defaultEnd,
  endOptions,
  fits,
  inSeason,
  openingWindow,
  placesNeeded,
  resourceDay,
  startOptions,
  type BookingResource,
  type OccupancyEntry,
  type OpeningHours,
} from './model';

const DAY = '2026-12-22'; // Tuesday
const at = (time: string, day = DAY) => {
  const [h = 0, m = 0] = time.split(':').map(Number);
  return zonedDate(day, h * 60 + m);
};
const settings = { stepMinutes: 5, graceMinutes: 10, maxFutureBookings: 3 };

const gym: BookingResource = {
  id: 'gym',
  booking_mode: 'shared',
  capacity: 5,
  min_minutes: 10,
  max_minutes: 120,
  advance_days: 14,
  lead_minutes: 0,
  season_start: null,
  season_end: null,
};
const bike: BookingResource = { ...gym, id: 'bike', booking_mode: 'exclusive', capacity: 1, max_minutes: 60 };
const sauna: BookingResource = {
  ...gym,
  id: 'sauna',
  booking_mode: 'exclusive_or_shared',
  capacity: 4,
  lead_minutes: 60,
};
const pool: BookingResource = { ...gym, id: 'pool', capacity: null, season_start: '06-01', season_end: '08-31' };

const hours: OpeningHours[] = ['gym', 'bike', 'sauna', 'pool'].flatMap((resourceId) =>
  [1, 2, 3, 4, 5, 6, 7].map((isoWeekday) => ({ resourceId, isoWeekday, opensMinutes: 6 * 60, closesMinutes: 22 * 60 })),
);

const entry = (
  changes: Partial<OccupancyEntry> & Pick<OccupancyEntry, 'resourceId' | 'start' | 'end'>,
): OccupancyEntry => ({
  kind: 'reservation',
  reservationId: `${changes.resourceId}-${changes.start.toISOString()}`,
  isOwn: false,
  exclusive: false,
  partySize: 1,
  checkedIn: false,
  owner: { apartmentCode: 'E23', fullName: null, phone: null, email: null },
  reason: null,
  ...changes,
});

const window = openingWindow('gym', hours, DAY);
if (!window) throw new Error('fixture: gym must be open');

describe('availability segments', () => {
  it('[FR-BOOK-001] splits the day into free, partly booked, full and cleaning periods', () => {
    const entries = [
      entry({ resourceId: 'gym', start: at('15:00'), end: at('16:00'), partySize: 3 }),
      entry({ resourceId: 'gym', start: at('15:30'), end: at('16:00'), partySize: 2 }),
      entry({ resourceId: 'gym', kind: 'cleaning', start: at('12:00'), end: at('13:00') }),
      entry({ resourceId: 'bike', start: at('09:00'), end: at('10:00') }),
    ];

    const segments = daySegments(gym, window, entries).map((s) => [s.state, s.free, s.start.getTime()]);

    expect(segments).toEqual([
      ['free', 5, at('06:00').getTime()],
      ['cleaning', 5, at('12:00').getTime()],
      ['free', 5, at('13:00').getTime()],
      ['partial', 2, at('15:00').getTime()],
      ['full', 0, at('15:30').getTime()],
      ['free', 5, at('16:00').getTime()],
    ]);
  });

  it('[BR-014] an exclusive sauna booking takes every place', () => {
    const entries = [entry({ resourceId: 'sauna', start: at('18:00'), end: at('19:00'), exclusive: true })];
    const segments = daySegments(sauna, window, entries);

    expect(segments.find((s) => s.start.getTime() === at('18:00').getTime())?.state).toBe('full');
    expect(placesNeeded(sauna, true, 1)).toBe(4);
    expect(placesNeeded(sauna, false, 3)).toBe(3);
  });

  it('[BR-009] maintenance blocks the period and keeps its reason', () => {
    const entries = [
      entry({ resourceId: 'gym', kind: 'maintenance', start: at('08:00'), end: at('10:00'), reason: 'New floor' }),
    ];
    const segments = daySegments(gym, window, entries);

    expect(segments[1]).toMatchObject({ state: 'maintenance', reason: 'New floor' });
    expect(fits(segments, at('09:00'), at('09:30'), 1)).toBe(false);
  });
});

describe('start and end options', () => {
  const now = at('15:12');

  it('[BR-003] [FR-BOOK-001] offers starts on the 5-minute grid, none before the current time', () => {
    const segments = daySegments(gym, window, []);
    const starts = startOptions({ resource: gym, segments, settings, now, needed: 1 });

    expect(starts[0]?.getTime()).toBe(at('15:15').getTime());
    expect(starts.at(-1)?.getTime()).toBe(at('21:50').getTime());
  });

  it('[BR-019] a lead time replaces the grace period', () => {
    const segments = daySegments(sauna, window, []);
    const starts = startOptions({ resource: sauna, segments, settings, now, needed: 1 });

    expect(starts[0]?.getTime()).toBe(at('16:15').getTime());
  });

  it('[BR-017] a party must fit for the whole period', () => {
    const entries = [entry({ resourceId: 'gym', start: at('17:00'), end: at('18:00'), partySize: 4 })];
    const segments = daySegments(gym, window, entries);
    const ends = endOptions({ resource: gym, segments, settings, start: at('16:30'), needed: 2 });

    expect(ends[0]?.getTime()).toBe(at('16:40').getTime());
    expect(ends.at(-1)?.getTime()).toBe(at('17:00').getTime());
    expect(startOptions({ resource: gym, segments, settings, now, needed: 2 }).map((d) => d.getTime())).not.toContain(
      at('17:00').getTime(),
    );
  });

  it('[BR-002] ends between the minimum and maximum duration and before closing', () => {
    const segments = daySegments(bike, window, []);
    const ends = endOptions({ resource: bike, segments, settings, start: at('21:30'), needed: 1 });

    expect(ends.map((d) => d.getTime())).toEqual(
      [at('21:40'), at('21:45'), at('21:50'), at('21:55'), at('22:00')].map((d) => d.getTime()),
    );
    expect(
      endOptions({ resource: bike, segments, settings, start: at('10:00'), needed: 1 })
        .at(-1)
        ?.getTime(),
    ).toBe(at('11:00').getTime());
  });

  it('[FR-BOOK-002] suggests one hour, or the longest allowed duration', () => {
    const segments = daySegments(gym, window, []);
    const ends = endOptions({ resource: gym, segments, settings, start: at('10:00'), needed: 1 });

    expect(defaultEnd(ends, at('10:00'))?.getTime()).toBe(at('11:00').getTime());
    expect(defaultEnd([at('10:10'), at('10:15')], at('10:00'))?.getTime()).toBe(at('10:15').getTime());
  });
});

describe('resource status for a day', () => {
  const base = { hours, settings, day: DAY, today: DAY };

  it('[FR-BOOK-001] shows free places now for shared resources', () => {
    const entries = [entry({ resourceId: 'gym', start: at('15:00'), end: at('16:00'), partySize: 2 })];
    const { status } = resourceDay({ ...base, resource: gym, entries, now: at('15:12') });

    expect(status).toEqual({ kind: 'placesNow', free: 3, capacity: 5 });
  });

  it('[FR-BOOK-001] shows until when an exclusive device is booked or free', () => {
    const entries = [
      entry({ resourceId: 'bike', start: at('15:00'), end: at('15:45') }),
      entry({ resourceId: 'bike', start: at('19:00'), end: at('20:00') }),
    ];

    expect(resourceDay({ ...base, resource: bike, entries, now: at('15:12') }).status).toEqual({
      kind: 'bookedUntil',
      time: at('15:45'),
    });
    expect(resourceDay({ ...base, resource: bike, entries, now: at('16:00') }).status).toEqual({
      kind: 'freeUntil',
      time: at('19:00'),
    });
  });

  it('[BR-019] a resource with lead time says from when it can be booked', () => {
    expect(resourceDay({ ...base, resource: sauna, entries: [], now: at('15:12') }).status).toEqual({
      kind: 'freeFrom',
      time: at('16:15'),
    });
  });

  it('[FR-BOOK-001] the pool shows how many people are there now', () => {
    const summer = { ...base, day: '2026-07-01', today: '2026-07-01' };
    const entries = [
      entry({ resourceId: 'pool', start: at('10:00', '2026-07-01'), end: at('12:00', '2026-07-01'), partySize: 3 }),
    ];

    expect(resourceDay({ ...summer, resource: pool, entries, now: at('11:00', '2026-07-01') }).status).toEqual({
      kind: 'openNow',
      people: 3,
    });
  });

  it('[BR-020] outside the season the resource says so', () => {
    expect(inSeason(pool, '2026-12-22')).toBe(false);
    expect(inSeason({ season_start: '11-01', season_end: '02-28' }, '2027-01-15')).toBe(true);
    expect(resourceDay({ ...base, resource: pool, entries: [], now: at('11:00') }).status).toEqual({
      kind: 'outOfSeason',
    });
  });

  it('[BR-005] a day beyond the advance window says when it becomes bookable', () => {
    const status = resourceDay({ ...base, resource: bike, entries: [], day: '2027-01-10', now: at('11:00') }).status;
    expect(status).toEqual({ kind: 'notYetBookable', from: '2026-12-27' });
  });

  it('[BR-004] after closing time today the resource is closed', () => {
    expect(resourceDay({ ...base, resource: gym, entries: [], now: at('22:30') }).status).toEqual({
      kind: 'closedNow',
    });
    expect(resourceDay({ ...base, resource: gym, hours: [], entries: [], now: at('10:00') }).status).toEqual({
      kind: 'closed',
    });
  });

  it('[FR-BOOK-001] the day bars share one hour axis', () => {
    expect(dayAxis([window, null], DAY)).toEqual({ from: 360, to: 1320 });
    expect(dayAxis([], DAY)).toEqual({ from: 360, to: 1320 });
  });

  it('[BR-004] the axis reaches midnight when a resource closes at 24:00', () => {
    const relax = openingWindow(
      'relax',
      [{ resourceId: 'relax', isoWeekday: 2, opensMinutes: 360, closesMinutes: 1440 }],
      DAY,
    );
    expect(dayAxis([window, relax], DAY)).toEqual({ from: 360, to: 1440 });
  });

  it('[FR-BOOK-001] axis ticks at every even full hour strictly inside the axis', () => {
    const hours = (axis: { from: number; to: number }) => axisTicks(axis).map((m) => m / 60);
    expect(hours({ from: 360, to: 1440 })).toEqual([8, 10, 12, 14, 16, 18, 20, 22]);
    expect(hours({ from: 360, to: 1320 })).toEqual([8, 10, 12, 14, 16, 18, 20]);
    expect(hours({ from: 420, to: 1260 })).toEqual([8, 10, 12, 14, 16, 18, 20]);
    expect(hours({ from: 0, to: 1440 })).toEqual([2, 4, 6, 8, 10, 12, 14, 16, 18, 20, 22]);
  });
});

describe('quick start', () => {
  const bikeWindow = openingWindow('bike', hours, DAY);
  if (!bikeWindow) throw new Error('fixture: bike must be open');
  // Someone else has the bike 15:30–16:00.
  const bikeSegments = daySegments(bike, bikeWindow, [
    entry({ resourceId: 'bike', start: at('15:30'), end: at('16:00') }),
  ]);

  it('[BR-022] starts now rounded down to the time step', () => {
    expect(quickStartTime(at('15:14'), 5)).toEqual(at('15:10'));
    expect(quickStartTime(at('15:10'), 5)).toEqual(at('15:10'));
    expect(quickStartTime(new Date(at('15:14').getTime() + 59_000), 15)).toEqual(at('15:00'));
  });

  it('[BR-002] offers durations from min to max in time steps', () => {
    expect(durationOptions({ min_minutes: 10, max_minutes: 30 }, settings)).toEqual([10, 15, 20, 25, 30]);
  });

  it('[FR-BOOK-009] is offered today when the minimum duration is free from now', () => {
    expect(quickStartOffered({ resource: bike, segments: bikeSegments, settings, now: at('15:12'), day: DAY })).toBe(
      true,
    );
    expect(quickStartOffered({ resource: bike, segments: bikeSegments, settings, now: at('15:27'), day: DAY })).toBe(
      false,
    );
    expect(quickStartOffered({ resource: bike, segments: bikeSegments, settings, now: at('21:55'), day: DAY })).toBe(
      false,
    );
    expect(
      quickStartOffered({ resource: bike, segments: bikeSegments, settings, now: at('15:12', '2026-12-21'), day: DAY }),
    ).toBe(false);
  });

  it('[BR-024] is not offered for resources with a lead time', () => {
    const saunaWindow = openingWindow('sauna', hours, DAY);
    if (!saunaWindow) throw new Error('fixture');
    const segments = daySegments(sauna, saunaWindow, []);
    expect(quickStartOffered({ resource: sauna, segments, settings, now: at('15:12'), day: DAY })).toBe(false);
  });

  it('[BR-021] rejects a duration that runs into another booking and offers the longest free one', () => {
    const start = at('15:10');
    expect(
      checkQuickStart({ resource: bike, segments: bikeSegments, settings, start, minutes: 20, needed: 1 }),
    ).toEqual({ ok: true });
    expect(
      checkQuickStart({ resource: bike, segments: bikeSegments, settings, start, minutes: 30, needed: 1 }),
    ).toEqual({
      ok: false,
      busyFrom: at('15:30'),
      longest: 20,
    });
    expect(
      checkQuickStart({ resource: bike, segments: bikeSegments, settings, start: at('15:25'), minutes: 30, needed: 1 }),
    ).toEqual({
      ok: false,
      busyFrom: at('15:30'),
      longest: null,
    });
  });

  it('[BR-014] a shared quick start needs places for the whole party', () => {
    const segments = daySegments(gym, window, [
      entry({ resourceId: 'gym', start: at('15:40'), end: at('16:00'), partySize: 4 }),
    ]);
    expect(checkQuickStart({ resource: gym, segments, settings, start: at('15:10'), minutes: 60, needed: 2 })).toEqual({
      ok: false,
      busyFrom: at('15:40'),
      longest: 30,
    });
    expect(checkQuickStart({ resource: gym, segments, settings, start: at('15:10'), minutes: 60, needed: 1 })).toEqual({
      ok: true,
    });
  });

  it('[BR-004] names closing time as the first blocked moment', () => {
    expect(firstBlocked(bikeSegments, at('21:30'), at('22:30'), 1)).toEqual(at('22:00'));
    expect(firstBlocked(bikeSegments, at('05:30'), at('06:30'), 1)).toEqual(at('05:30'));
    expect(firstBlocked(bikeSegments, at('16:00'), at('17:00'), 1)).toBeNull();
  });
});

describe('extend', () => {
  it('[BR-023] offers +15/+30/… while free and within the max duration', () => {
    const bikeWindow = openingWindow('bike', hours, DAY);
    if (!bikeWindow) throw new Error('fixture');
    const own = { start: at('15:00'), end: at('15:30'), partySize: 1, exclusive: true };
    const segments = daySegments(bike, bikeWindow, [
      entry({ resourceId: 'bike', ...own, isOwn: true }),
      entry({ resourceId: 'bike', start: at('16:00'), end: at('16:30') }),
    ]);

    expect(extendOptions({ resource: bike, segments, reservation: own })).toEqual([
      { minutes: 15, end: at('15:45'), problem: null },
      { minutes: 30, end: at('16:00'), problem: null },
      { minutes: 45, end: at('16:15'), problem: { kind: 'maxDuration', max: 60 } },
      { minutes: 60, end: at('16:30'), problem: { kind: 'maxDuration', max: 60 } },
    ]);
  });

  it('[BR-023] names the busy time and closing time', () => {
    const own = { start: at('21:00'), end: at('21:30'), partySize: 2, exclusive: false };
    const segments = daySegments(gym, window, [
      entry({ resourceId: 'gym', ...own, isOwn: true }),
      entry({ resourceId: 'gym', start: at('21:40'), end: at('22:00'), partySize: 4 }),
    ]);
    expect(extendOptions({ resource: gym, segments, reservation: own, steps: [5, 15, 45] })).toEqual([
      { minutes: 5, end: at('21:35'), problem: null },
      { minutes: 15, end: at('21:45'), problem: { kind: 'busy', from: at('21:40') } },
      { minutes: 45, end: at('22:15'), problem: { kind: 'busy', from: at('21:40') } },
    ]);
    const late = { start: at('21:30'), end: at('21:45'), partySize: 1, exclusive: false };
    expect(
      extendOptions({ resource: gym, segments: daySegments(gym, window, []), reservation: late, steps: [30] }),
    ).toEqual([{ minutes: 30, end: at('22:15'), problem: { kind: 'closes', at: at('22:00') } }]);
  });
});

describe('day bar details', () => {
  it('[FR-BOOK-011] lists each reservation once with its own times, in start order', () => {
    const a = entry({ resourceId: 'gym', reservationId: 'a', start: at('17:00'), end: at('18:00'), partySize: 3 });
    const b = entry({ resourceId: 'gym', reservationId: 'b', start: at('16:30'), end: at('17:30'), partySize: 1 });
    const segments = daySegments(gym, window, [a, b]);

    expect(barReservations(segments).map((r) => [r.reservationId, r.partySize])).toEqual([
      ['b', 1],
      ['a', 3],
    ]);
  });
});
