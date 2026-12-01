import { describe, expect, it } from 'vitest';
import { formatTime, formatTimeRange, parseTstzRange, toTstzRange } from './datetime';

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
