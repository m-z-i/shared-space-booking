// Resource administration: form values ⇄ rows, opening hours, cleaning/maintenance overlaps
// (FR-RES-001…004, FR-RES-006). Pure functions, no I/O.
import type { Resource } from '@/features/resources/model';
import { SUPPORTED_LANGUAGES, type Language } from '@/i18n';
import type { Json } from '@/lib/database.types';
import { addDays, isoWeekday, localDay, timeOfDayMinutes, zonedDate } from '@/lib/datetime';

export type AdminResource = Resource & { active: boolean };
export type BookingMode = Resource['booking_mode'];

export type HoursRow = { iso_weekday: number; opens_at: string; closes_at: string };
export type CleaningWindow = {
  id: string;
  resource_id: string;
  iso_weekday: number;
  starts_at: string;
  ends_at: string;
};
export type MaintenanceWindow = { id: string; resource_id: string; start: Date; end: Date; reason: string | null };
export type UpcomingReservation = {
  id: string;
  start: Date;
  end: Date;
  ownerName: string | null;
  ownerEmail: string | null;
};

export const WEEKDAYS = [1, 2, 3, 4, 5, 6, 7] as const;

export type DayHours = { open: boolean; opens: string; closes: string };
export type MonthDay = { month: number; day: number };

/** Strings where the inputs are text, so empty fields can be validated (schemas.ts). */
export type ResourceFormValues = {
  key: string;
  category: Resource['category'];
  bookingMode: BookingMode;
  /** '' = unlimited (shared only). */
  capacity: string;
  names: Record<Language, string>;
  descriptions: Record<Language, string>;
  minMinutes: string;
  maxMinutes: string;
  advanceDays: string;
  leadMinutes: string;
  active: boolean;
  seasonOn: boolean;
  seasonStart: MonthDay;
  seasonEnd: MonthDay;
  sameHours: boolean;
  /** Index 0 = Monday … 6 = Sunday. */
  hours: DayHours[];
};

const hhmm = (value: string) => value.slice(0, 5);

/**
 * Midnight closing (BR-004): stored as `24:00` (end of the day), entered as `00:00` because time
 * inputs cannot show 24:00.
 */
export const MIDNIGHT_INPUT = '00:00';
const closesFromRow = (value: string) => (hhmm(value) === '24:00' ? MIDNIGHT_INPUT : hhmm(value));
const closesToRow = (value: string) => (value === MIDNIGHT_INPUT ? '24:00' : value);
/** A closing time as compared with the opening time: `00:00` means the end of the day. */
export const closesSortKey = (value: string) => (value === MIDNIGHT_INPUT ? '24:00' : value);

function textPerLanguage(value: Json | undefined): Record<Language, string> {
  const source = value && typeof value === 'object' && !Array.isArray(value) ? value : {};
  return Object.fromEntries(
    SUPPORTED_LANGUAGES.map((lng) => [lng, typeof source[lng] === 'string' ? source[lng] : '']),
  ) as Record<Language, string>;
}

function parseMonthDay(value: string | null, fallback: MonthDay): MonthDay {
  const match = value ? /^(\d{2})-(\d{2})$/.exec(value) : null;
  return match ? { month: Number(match[1]), day: Number(match[2]) } : fallback;
}

const pad = (n: number) => String(n).padStart(2, '0');
export const formatMonthDay = ({ month, day }: MonthDay) => `${pad(month)}-${pad(day)}`;

/** Days in a month for a season day; February allows the 29th (BR-020 repeats yearly). */
export function daysInMonth(month: number): number {
  return [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31;
}

const DEFAULT_DAY: DayHours = { open: true, opens: '06:00', closes: '22:00' };

export function newResourceForm(): ResourceFormValues {
  const empty = textPerLanguage(undefined);
  return {
    key: '',
    category: 'fitness',
    bookingMode: 'exclusive',
    capacity: '1',
    names: empty,
    descriptions: { ...empty },
    minMinutes: '10',
    maxMinutes: '60',
    advanceDays: '30',
    leadMinutes: '0',
    active: true,
    seasonOn: false,
    seasonStart: { month: 5, day: 1 },
    seasonEnd: { month: 9, day: 30 },
    sameHours: true,
    hours: WEEKDAYS.map(() => ({ ...DEFAULT_DAY })),
  };
}

export function formFromResource(resource: AdminResource, hours: readonly HoursRow[]): ResourceFormValues {
  const days = WEEKDAYS.map((weekday): DayHours => {
    const row = hours.find((h) => h.iso_weekday === weekday);
    return row
      ? { open: true, opens: hhmm(row.opens_at), closes: closesFromRow(row.closes_at) }
      : { ...DEFAULT_DAY, open: false };
  });
  const first = days[0];
  const sameHours =
    first !== undefined &&
    days.every((d) => d.open === first.open && d.opens === first.opens && d.closes === first.closes);
  return {
    key: resource.key,
    category: resource.category,
    bookingMode: resource.booking_mode,
    capacity: resource.capacity === null ? '' : String(resource.capacity),
    names: textPerLanguage(resource.name),
    descriptions: textPerLanguage(resource.description),
    minMinutes: String(resource.min_minutes),
    maxMinutes: String(resource.max_minutes),
    advanceDays: String(resource.advance_days),
    leadMinutes: String(resource.lead_minutes),
    active: resource.active,
    seasonOn: resource.season_start !== null,
    seasonStart: parseMonthDay(resource.season_start, { month: 5, day: 1 }),
    seasonEnd: parseMonthDay(resource.season_end, { month: 9, day: 30 }),
    sameHours,
    hours: days,
  };
}

/** Only filled languages are stored; missing ones fall back to hu, then en (FR-RES-001). */
function compactText(values: Record<Language, string>): Record<string, string> {
  return Object.fromEntries(
    SUPPORTED_LANGUAGES.map((lng) => [lng, values[lng].trim()] as const).filter(([, text]) => text !== ''),
  );
}

/** Columns of `resources` for insert/update; the key is set only on create. */
export function rowFromForm(values: ResourceFormValues) {
  return {
    category: values.category,
    booking_mode: values.bookingMode,
    capacity: values.bookingMode === 'exclusive' ? 1 : values.capacity.trim() === '' ? null : Number(values.capacity),
    name: compactText(values.names),
    description: compactText(values.descriptions),
    min_minutes: Number(values.minMinutes),
    max_minutes: Number(values.maxMinutes),
    advance_days: Number(values.advanceDays),
    lead_minutes: Number(values.leadMinutes),
    active: values.active,
    season_start: values.seasonOn ? formatMonthDay(values.seasonStart) : null,
    season_end: values.seasonOn ? formatMonthDay(values.seasonEnd) : null,
  };
}

/** Opening hours rows; closed days are left out (BR-004). With "same every day", Monday's hours apply to all. */
export function hoursFromForm(values: ResourceFormValues): HoursRow[] {
  return WEEKDAYS.flatMap((weekday, index) => {
    const day = values.sameHours ? values.hours[0] : values.hours[index];
    return day?.open ? [{ iso_weekday: weekday, opens_at: day.opens, closes_at: closesToRow(day.closes) }] : [];
  });
}

/** Short text for the list: "06:00–22:00" when all open days match, otherwise null (varies). */
export function hoursSummary(hours: readonly HoursRow[]): string | null {
  const first = hours[0];
  if (!first) return null;
  return hours.every((h) => h.opens_at === first.opens_at && h.closes_at === first.closes_at)
    ? `${hhmm(first.opens_at)}–${hhmm(first.closes_at)}`
    : null;
}

/** Move `id` one place up (-1) or down (+1); returns the new id order. */
export function moveInOrder(ids: readonly string[], id: string, direction: -1 | 1): string[] {
  const from = ids.indexOf(id);
  const to = from + direction;
  if (from < 0 || to < 0 || to >= ids.length) return [...ids];
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export const overlaps = (a: { start: Date; end: Date }, b: { start: Date; end: Date }) =>
  a.start < b.end && b.start < a.end;

/** Reservations a weekly cleaning window would collide with, in complex local time (FR-RES-006). */
export function hitByCleaning(
  reservations: readonly UpcomingReservation[],
  window: Pick<CleaningWindow, 'iso_weekday' | 'starts_at' | 'ends_at'>,
): UpcomingReservation[] {
  return reservations.filter((r) => {
    for (let day = localDay(r.start); day <= localDay(r.end); day = addDays(day, 1)) {
      if (isoWeekday(day) !== window.iso_weekday) continue;
      const block = {
        start: zonedDate(day, timeOfDayMinutes(window.starts_at)),
        end: zonedDate(day, timeOfDayMinutes(window.ends_at)),
      };
      if (overlaps(r, block)) return true;
    }
    return false;
  });
}

/** `YYYY-MM-DDTHH:mm` from a datetime-local input, read as complex wall-clock time. */
export function fromLocalInput(value: string): Date | null {
  const match = /^(\d{4}-\d{2}-\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match?.[1]) return null;
  return zonedDate(match[1], Number(match[2]) * 60 + Number(match[3]));
}
