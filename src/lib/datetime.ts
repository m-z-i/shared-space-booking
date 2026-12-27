/** Until settings load, times are shown in the default complex timezone (NFR-I18N-001). */
export const DEFAULT_TIMEZONE = 'Europe/Budapest';

let complexTimeZone = DEFAULT_TIMEZONE;

/** The complex timezone all business times are shown in; admins set it (FR-ADM-003). */
export function complexTimezone(): string {
  return complexTimeZone;
}

export function isValidTimezone(value: string): boolean {
  try {
    new Intl.DateTimeFormat('en', { timeZone: value });
    return value !== '';
  } catch {
    return false;
  }
}

/** Switch the complex timezone; unknown names are ignored. Returns the zone in use. */
export function setComplexTimezone(value: string): string {
  if (value !== complexTimeZone && isValidTimezone(value)) {
    complexTimeZone = value;
    cache.clear();
    partsFormatter = createPartsFormatter();
  }
  return complexTimeZone;
}

const cache = new Map<string, Intl.DateTimeFormat>();

function formatter(locale: string, options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const key = `${locale}|${JSON.stringify(options)}`;
  let fmt = cache.get(key);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat(locale, { timeZone: complexTimeZone, ...options });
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

/**
 * A yearly day such as a season boundary (`MM-DD`, BR-020) as day and month without a year, e.g.
 * "1 May" / "május 1.". Invalid input is returned unchanged.
 */
export function formatDayMonth(monthDay: string, locale: string): string {
  const match = /^(\d{2})-(\d{2})$/.exec(monthDay);
  if (!match) return monthDay;
  // A leap year, so 02-29 is valid; UTC so the day never shifts.
  const date = new Date(Date.UTC(2000, Number(match[1]) - 1, Number(match[2])));
  return new Intl.DateTimeFormat(locale, { timeZone: 'UTC', day: 'numeric', month: 'long' }).format(date);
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

// --- Local calendar math in the complex timezone ------------------------------------------------
// Days are `YYYY-MM-DD` strings in the complex timezone; times of day are minutes since local midnight.

const createPartsFormatter = () =>
  new Intl.DateTimeFormat('en-US', {
    timeZone: complexTimeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });

let partsFormatter = createPartsFormatter();

function zonedParts(date: Date) {
  const parts: Record<string, number> = {};
  for (const part of partsFormatter.formatToParts(date)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value);
  }
  return {
    year: parts.year ?? 0,
    month: parts.month ?? 1,
    day: parts.day ?? 1,
    hour: parts.hour ?? 0,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  };
}

/** Offset of the complex timezone from UTC at `date`, in minutes (e.g. 60 in winter, 120 in summer). */
function offsetMinutes(date: Date): number {
  const p = zonedParts(date);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60000);
}

const pad = (value: number) => String(value).padStart(2, '0');

/** Local calendar day of `date`, e.g. `2026-12-22`. */
export function localDay(date: Date): string {
  const p = zonedParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

function splitDay(day: string): [number, number, number] {
  const [year = 1970, month = 1, date = 1] = day.split('-').map(Number);
  return [year, month, date];
}

/** The instant of local wall-clock `minutes` after midnight of `day` (1440 = next midnight). */
export function zonedDate(day: string, minutes: number): Date {
  const [year, month, date] = splitDay(day);
  const guess = Date.UTC(year, month - 1, date, 0, minutes);
  const first = guess - offsetMinutes(new Date(guess)) * 60000;
  return new Date(guess - offsetMinutes(new Date(first)) * 60000);
}

/** Minutes from local midnight of `day` to `date` (may exceed 1440 or be negative). */
export function minutesIntoDay(date: Date, day: string): number {
  return Math.round((date.getTime() - zonedDate(day, 0).getTime()) / 60000);
}

export function addDays(day: string, days: number): string {
  const [year, month, date] = splitDay(day);
  const next = new Date(Date.UTC(year, month - 1, date + days));
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`;
}

/** ISO weekday of `day`: 1 = Monday … 7 = Sunday. */
export function isoWeekday(day: string): number {
  const [year, month, date] = splitDay(day);
  return new Date(Date.UTC(year, month - 1, date)).getUTCDay() || 7;
}

/** Postgres `time` such as `06:00:00` or `24:00:00` as minutes after midnight. */
export function timeOfDayMinutes(value: string): number {
  const [hours = 0, minutes = 0] = value.split(':').map(Number);
  return hours * 60 + minutes;
}

/** Noon of a local day: a safe instant for formatting the day itself. */
export function dayAsDate(day: string): Date {
  return zonedDate(day, 12 * 60);
}

export function formatLongDate(value: Date | string, locale: string): string {
  return formatter(locale, { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(value));
}

/** Short weekday (`Mon`) and day of month (`22`) for the day picker. */
export function formatDayParts(day: string, locale: string): { weekday: string; date: string; month: string } {
  const date = dayAsDate(day);
  return {
    weekday: formatter(locale, { weekday: 'short' }).format(date),
    date: formatter(locale, { day: 'numeric' }).format(date),
    month: formatter(locale, { month: 'long' }).format(date),
  };
}

/** Weekday name for an ISO weekday (1 = Monday … 7 = Sunday), e.g. "Monday". */
export function formatWeekday(isoDay: number, locale: string): string {
  // 2024-01-01 was a Monday.
  return formatter(locale, { weekday: 'long' }).format(dayAsDate(addDays('2024-01-01', isoDay - 1)));
}

/** Month name (1 = January), e.g. "May". */
export function formatMonth(month: number, locale: string): string {
  return formatter(locale, { month: 'long' }).format(dayAsDate(`2024-${String(month).padStart(2, '0')}-15`));
}

/** A period like "Tue, 22 Dec 14:00–15:30", or with both dates when it spans days. */
export function formatPeriod(start: Date, end: Date, locale: string): string {
  return localDay(start) === localDay(new Date(end.getTime() - 1))
    ? `${formatDate(start, locale)} ${formatTimeRange(start, end, locale)}`
    : `${formatDateTime(start, locale)} – ${formatDateTime(end, locale)}`;
}
