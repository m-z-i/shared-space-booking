import { describe, expect, it } from 'vitest';
import {
  addDays,
  complexTimezone,
  DEFAULT_TIMEZONE,
  formatDayMonth,
  formatTime,
  formatTimeRange,
  isoWeekday,
  localDay,
  minutesIntoDay,
  parseTstzRange,
  setComplexTimezone,
  timeOfDayMinutes,
  toTstzRange,
  zonedDate,
} from './datetime';

describe('datetime', () => {
  it('[NFR-I18N-001] formats times in Europe/Budapest regardless of input offset', () => {
    // 12:00 UTC on a winter day is 13:00 in Budapest (CET, UTC+1)
    expect(formatTime('2026-12-01T12:00:00Z', 'hu')).toBe('13:00');
  });

  it('[NFR-I18N-001] respects daylight saving time', () => {
    // 12:00 UTC in July is 14:00 in Budapest (CEST, UTC+2)
    expect(formatTime('2026-07-01T12:00:00Z', 'en-GB')).toBe('14:00');
  });

  it('formats a range with an en dash', () => {
    expect(formatTimeRange('2026-12-01T09:00:00Z', '2026-12-01T10:30:00Z', 'hu')).toBe('10:00–11:30');
  });

  it('parses Postgres tstzrange literals', () => {
    const range = parseTstzRange('["2026-12-01 10:00:00+00","2026-12-01 11:00:00+00")');
    expect(range?.start.toISOString()).toBe('2026-12-01T10:00:00.000Z');
    expect(range?.end.toISOString()).toBe('2026-12-01T11:00:00.000Z');
  });

  it('parses ranges with non-UTC offsets', () => {
    const range = parseTstzRange('["2026-12-01 11:00:00+01","2026-12-01 12:30:00+01")');
    expect(range?.start.toISOString()).toBe('2026-12-01T10:00:00.000Z');
    expect(range?.end.toISOString()).toBe('2026-12-01T11:30:00.000Z');
  });

  it('returns null for empty or malformed ranges', () => {
    expect(parseTstzRange('empty')).toBeNull();
    expect(parseTstzRange('[foo,bar)')).toBeNull();
  });

  it('builds half-open ranges', () => {
    expect(toTstzRange(new Date('2026-12-01T10:00:00Z'), new Date('2026-12-01T11:00:00Z'))).toBe(
      '[2026-12-01T10:00:00.000Z,2026-12-01T11:00:00.000Z)',
    );
  });
});

describe('local calendar math (Europe/Budapest)', () => {
  it('[BR-015] converts wall-clock minutes to instants across DST', () => {
    expect(zonedDate('2026-12-22', 6 * 60).toISOString()).toBe('2026-12-22T05:00:00.000Z');
    expect(zonedDate('2026-07-01', 6 * 60).toISOString()).toBe('2026-07-01T04:00:00.000Z');
    // 2026-03-29: clocks go 02:00 -> 03:00
    expect(zonedDate('2026-03-29', 4 * 60).toISOString()).toBe('2026-03-29T02:00:00.000Z');
    expect(zonedDate('2026-12-22', 24 * 60).toISOString()).toBe('2026-12-22T23:00:00.000Z');
  });

  it('[BR-005] finds the local day and minutes of an instant', () => {
    const lateEvening = new Date('2026-12-22T23:30:00Z');
    expect(localDay(lateEvening)).toBe('2026-12-23');
    expect(minutesIntoDay(lateEvening, '2026-12-23')).toBe(30);
    expect(minutesIntoDay(lateEvening, '2026-12-22')).toBe(1470);
  });

  it('[BR-004] counts days and weekdays and reads opening times', () => {
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(isoWeekday('2026-12-21')).toBe(1);
    expect(isoWeekday('2026-12-27')).toBe(7);
    expect(timeOfDayMinutes('06:30:00')).toBe(390);
    expect(timeOfDayMinutes('24:00:00')).toBe(1440);
  });
});

describe('complex timezone set by admins', () => {
  it('[FR-ADM-003] formats times and days in the timezone from settings', () => {
    const instant = new Date('2026-12-22T23:30:00Z');
    try {
      expect(localDay(instant)).toBe('2026-12-23');
      expect(setComplexTimezone('Europe/London')).toBe('Europe/London');
      expect(localDay(instant)).toBe('2026-12-22');
      expect(formatTime(instant, 'en-GB')).toBe('23:30');
      expect(zonedDate('2026-12-22', 0)).toEqual(new Date('2026-12-22T00:00:00Z'));
      expect(setComplexTimezone('Mars/Olympus')).toBe('Europe/London');
    } finally {
      setComplexTimezone(DEFAULT_TIMEZONE);
    }
    expect(complexTimezone()).toBe('Europe/Budapest');
  });
});

describe('formatDayMonth', () => {
  it('[BR-020] shows a yearly season day as day and month without a year in every language', () => {
    expect(formatDayMonth('05-01', 'en')).toBe('May 1');
    expect(formatDayMonth('09-30', 'hu')).toBe('szeptember 30.');
    expect(formatDayMonth('05-01', 'de')).toBe('1. Mai');
    expect(formatDayMonth('05-01', 'fr')).toBe('1 mai');
    expect(formatDayMonth('05-01', 'es')).toBe('1 de mayo');
    expect(formatDayMonth('02-29', 'en')).toBe('February 29');
    expect(formatDayMonth('bad', 'en')).toBe('bad');
  });
});
