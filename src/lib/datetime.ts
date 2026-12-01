/** All business times are shown in the complex's timezone (NFR-I18N-001). */
export const COMPLEX_TIMEZONE = 'Europe/Budapest';

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = cache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, { timeZone: COMPLEX_TIMEZONE, ...options });
    cache.set(key, fmt);
  }
  return fmt;
}

export function formatTime(value: Date | string, locale: string): string {
  return formatter(locale, { hour: '2-digit', minute: '2-digit' }).format(new Date(value));
}

export function formatDate(value: Date | string, locale: string): string {
  return formatter(locale, { weekday: 'short', day: 'numeric', month: 'short' }).format(new Date(value));
}

export function formatDateTime(value: Date | string, locale: string): string {
  return formatter(locale, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(value));
}

/** Format a reservation period like "14:00–15:30". */
export function formatTimeRange(start: Date | string, end: Date | string, locale: string): string {
  return `${formatTime(start, locale)}–${formatTime(end, locale)}`;
}

/** Postgres prints `2026-12-01 10:00:00+00`; normalise to ISO 8601 (`2026-12-01T10:00:00+00:00`). */
function parsePgTimestamp(value: string): Date {
  return new Date(
    value
      .trim()
      .replace(' ', 'T')
      .replace(/([+-]\d{2})$/, '$1:00'),
  );
}

/**
 * Parse a Postgres tstzrange literal such as `["2026-12-01 10:00:00+00","2026-12-01 11:00:00+00")`.
 * Returns `null` for empty/unbounded ranges.
 */
export function parseTstzRange(value: string): { start: Date; end: Date } | null {
  const match = /^[[(]"?([^",]+)"?,"?([^",]+)"?[\])]$/.exec(value.trim());
  if (!match?.[1] || !match[2]) return null;
  const start = parsePgTimestamp(match[1]);
  const end = parsePgTimestamp(match[2]);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return null;
  return { start, end };
}

/** Build a half-open tstzrange literal `[start,end)` for RPC calls. */
export function toTstzRange(start: Date, end: Date): string {
  return `[${start.toISOString()},${end.toISOString()})`;
}
