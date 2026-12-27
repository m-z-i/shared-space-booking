import { describe, expect, it } from 'vitest';
import { resourcesFixture } from '@/test/fixtures';
import {
  formFromResource,
  fromLocalInput,
  hitByCleaning,
  hoursFromForm,
  hoursSummary,
  moveInOrder,
  newResourceForm,
  rowFromForm,
  type AdminResource,
  type UpcomingReservation,
} from './model';
import { resourceSchema } from './schemas';

const [treadmill, gym, sauna] = resourcesFixture as [AdminResource, AdminResource, AdminResource];
const weekdays = (opens: string, closes: string) =>
  [1, 2, 3, 4, 5, 6, 7].map((d) => ({ iso_weekday: d, opens_at: `${opens}:00`, closes_at: `${closes}:00` }));

describe('resource admin model', () => {
  it('[FR-RES-001] round-trips a resource through the form unchanged', () => {
    const resource = { ...sauna, active: true, season_start: '05-01', season_end: '09-30' };
    const form = formFromResource(resource, weekdays('14:00', '22:00'));

    expect(form.sameHours).toBe(true);
    expect(form.seasonStart).toEqual({ month: 5, day: 1 });
    expect(rowFromForm(form)).toMatchObject({
      booking_mode: 'exclusive_or_shared',
      capacity: 4,
      name: { hu: 'Szauna', en: 'Sauna' },
      lead_minutes: 60,
      season_start: '05-01',
      season_end: '09-30',
      active: true,
    });
    expect(hoursFromForm(form)).toEqual(
      weekdays('14:00', '22:00').map((h) => ({ ...h, opens_at: '14:00', closes_at: '22:00' })),
    );
  });

  it('[BR-004] a midnight closing is entered as 00:00 and stored as 24:00', () => {
    const form = formFromResource({ ...sauna, active: true }, weekdays('06:00', '24:00'));
    expect(form.hours[0]).toEqual({ open: true, opens: '06:00', closes: '00:00' });
    expect(hoursFromForm(form)[0]).toEqual({ iso_weekday: 1, opens_at: '06:00', closes_at: '24:00' });
    expect(resourceSchema.safeParse({ ...form, key: 'sauna' }).success).toBe(true);
  });

  it('[BR-014] exclusive resources always have 1 place; an empty shared capacity is unlimited', () => {
    const exclusive = { ...newResourceForm(), bookingMode: 'exclusive' as const, capacity: '7' };
    const unlimited = { ...formFromResource({ ...gym, active: true }, []), capacity: '' };

    expect(rowFromForm(exclusive).capacity).toBe(1);
    expect(rowFromForm(unlimited).capacity).toBeNull();
  });

  it('[BR-004] closed days are left out; with "same every day" Monday applies to all', () => {
    const form = formFromResource({ ...treadmill, active: true }, weekdays('06:00', '22:00').slice(0, 5));
    expect(form.sameHours).toBe(false);
    expect(hoursFromForm(form).map((h) => h.iso_weekday)).toEqual([1, 2, 3, 4, 5]);

    expect(hoursFromForm({ ...form, sameHours: true }).map((h) => h.iso_weekday)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it('[FR-RES-001] summarises equal opening hours', () => {
    expect(hoursSummary(weekdays('06:00', '22:00'))).toBe('06:00–22:00');
    expect(
      hoursSummary([
        ...weekdays('06:00', '22:00').slice(0, 6),
        { iso_weekday: 7, opens_at: '08:00:00', closes_at: '20:00:00' },
      ]),
    ).toBeNull();
    expect(hoursSummary([])).toBeNull();
  });

  it('[FR-RES-001] moves a resource one place up or down', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'c', -1)).toEqual(['a', 'c', 'b']);
    expect(moveInOrder(['a', 'b', 'c'], 'a', 1)).toEqual(['b', 'a', 'c']);
    expect(moveInOrder(['a', 'b', 'c'], 'a', -1)).toEqual(['a', 'b', 'c']);
  });

  it('[FR-RES-006] finds reservations that overlap a weekly cleaning window in local time', () => {
    // 2026-12-28 is a Monday; Budapest is UTC+1 in winter.
    const reservation = (id: string, start: string, end: string): UpcomingReservation => ({
      id,
      start: new Date(start),
      end: new Date(end),
      ownerName: null,
      ownerEmail: null,
    });
    const list = [
      reservation('hit', '2026-12-28T12:30:00Z', '2026-12-28T13:30:00Z'), // Mon 13:30–14:30 local
      reservation('before', '2026-12-28T10:00:00Z', '2026-12-28T12:00:00Z'), // Mon 11:00–13:00 local
      reservation('tuesday', '2026-12-29T12:30:00Z', '2026-12-29T13:30:00Z'),
    ];

    expect(hitByCleaning(list, { iso_weekday: 1, starts_at: '13:00', ends_at: '14:00' }).map((r) => r.id)).toEqual([
      'hit',
    ]);
  });

  it('[FR-RES-004] reads datetime-local input as complex time', () => {
    expect(fromLocalInput('2026-12-28T10:00')?.toISOString()).toBe('2026-12-28T09:00:00.000Z');
    expect(fromLocalInput('2026-07-01T10:00')?.toISOString()).toBe('2026-07-01T08:00:00.000Z');
    expect(fromLocalInput('')).toBeNull();
  });

  it('[FR-RES-001] validates names, capacity per mode, durations and hours like the database', () => {
    const valid = formFromResource({ ...sauna, active: true }, weekdays('14:00', '22:00'));
    expect(resourceSchema.safeParse(valid).success).toBe(true);

    const issues = (values: typeof valid) =>
      resourceSchema.safeParse(values).error?.issues.map((i) => `${i.path.join('.')}:${i.message}`) ?? [];

    expect(issues({ ...valid, names: { ...valid.names, hu: ' ' } })).toContain('names.hu:resources.validation.nameHu');
    expect(issues({ ...valid, capacity: '1' })).toContain('capacity:resources.validation.capacityBoth');
    expect(issues({ ...valid, minMinutes: '60', maxMinutes: '30' })).toContain(
      'maxMinutes:resources.validation.maxBelowMin',
    );
    expect(issues({ ...valid, maxMinutes: '62' })).toContain('maxMinutes:resources.validation.step');
    expect(issues({ ...valid, hours: valid.hours.map((h) => ({ ...h, opens: '22:00', closes: '14:00' })) })).toContain(
      'hours.0.closes:resources.validation.closesBeforeOpens',
    );
    expect(issues({ ...valid, seasonOn: true, seasonStart: { month: 2, day: 30 } })).toContain(
      'seasonStart:resources.validation.seasonDay',
    );
    expect(issues({ ...valid, key: 'Sauna 2' })).toContain('key:resources.validation.key');
  });
});
