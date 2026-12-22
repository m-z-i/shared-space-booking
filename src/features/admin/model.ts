// Admin overview, reservation management and audit log: pure helpers (FR-ADM-001, -002, -004).
import type { Resource } from '@/features/resources/model';
import type { ReservationStatus } from '@/features/reservations/model';
import type { Json } from '@/lib/database.types';
import { addDays, localDay, zonedDate } from '@/lib/datetime';

/** Any resident's reservation with full owner details (admins see all, FR-ADM-002). */
export type AdminReservation = {
  id: string;
  resourceId: string;
  start: Date;
  end: Date;
  status: ReservationStatus;
  checkedInAt: Date | null;
  partySize: number;
  exclusive: boolean;
  cancelReason: string | null;
  ownerName: string | null;
  ownerEmail: string | null;
};

export type AdminState = 'upcoming' | 'running' | 'checkedIn' | 'completed' | 'cancelled';

/** State as an admin sees it at `now`; ended reservations count as completed before the job runs. */
export function adminState(r: Pick<AdminReservation, 'status' | 'start' | 'end'>, now: Date): AdminState {
  if (r.status === 'cancelled') return 'cancelled';
  if (r.status === 'completed' || r.end <= now) return 'completed';
  if (r.start > now) return 'upcoming';
  return r.status === 'checked_in' ? 'checkedIn' : 'running';
}

export const canCancel = (state: AdminState) => state === 'upcoming' || state === 'running' || state === 'checkedIn';

export type DayFilter = 'today' | 'tomorrow' | 'week' | 'past';

/** Day offsets from today: [first day, day after the last]. */
const DAY_OFFSETS: Record<DayFilter, readonly [number, number]> = {
  today: [0, 1],
  tomorrow: [1, 2],
  week: [0, 7],
  past: [-7, 1],
};

/** Local-day window for the reservation list: today, tomorrow, the next 7 days or the last 7 days. */
export function dayRange(filter: DayFilter, now: Date): { start: Date; end: Date } {
  const today = localDay(now);
  const [from, to] = DAY_OFFSETS[filter];
  return { start: zonedDate(addDays(today, from), 0), end: zonedDate(addDays(today, to), 0) };
}

/** `resourceId` is a resource id or 'all'. */
export type ReservationFilter = { query: string; resourceId: string; state: AdminState | 'all' };

/** Search by owner name, e-mail or apartment code; filter by resource and state (FR-ADM-002). */
export function filterReservations(
  list: readonly AdminReservation[],
  filter: ReservationFilter,
  now: Date,
  apartmentOf: (email: string | null) => string | null,
): AdminReservation[] {
  const query = filter.query.trim().toLowerCase();
  return list.filter(
    (r) =>
      (filter.resourceId === 'all' || r.resourceId === filter.resourceId) &&
      (filter.state === 'all' || adminState(r, now) === filter.state) &&
      (!query || [r.ownerName, r.ownerEmail, apartmentOf(r.ownerEmail)].some((v) => v?.toLowerCase().includes(query))),
  );
}

type NowResource = Pick<Resource, 'booking_mode' | 'capacity'>;

export type ResourceNow =
  | { kind: 'free'; until: Date | null }
  | { kind: 'busy'; until: Date; owner: AdminReservation }
  | { kind: 'places'; free: number; capacity: number }
  | { kind: 'people'; count: number };

/** What is happening on a resource right now, for the overview (FR-ADM-001). */
export function resourceNow(resource: NowResource, today: readonly AdminReservation[], now: Date): ResourceNow {
  const live = today.filter((r) => r.status !== 'cancelled' && r.status !== 'completed');
  const running = live.filter((r) => r.start <= now && now < r.end);
  const exclusive = running.find((r) => r.exclusive || resource.booking_mode === 'exclusive');
  if (exclusive) return { kind: 'busy', until: exclusive.end, owner: exclusive };

  const used = running.reduce((sum, r) => sum + r.partySize, 0);
  if (resource.capacity === null && used > 0) return { kind: 'people', count: used };
  if (resource.capacity !== null && used > 0)
    return { kind: 'places', free: Math.max(resource.capacity - used, 0), capacity: resource.capacity };

  const next = live.filter((r) => r.start > now).sort((a, b) => a.start.getTime() - b.start.getTime())[0];
  return { kind: 'free', until: next?.start ?? null };
}

// ---------------------------------------------------------------------------
// Audit log (FR-ADM-004)
// ---------------------------------------------------------------------------

export type AuditEntry = {
  id: number;
  createdAt: Date;
  actorId: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  before: Json | null;
  after: Json | null;
};

/** i18n keys under `admin:audit.kinds`, by `<entity>.<action>`. */
const KINDS = {
  'allowed_emails.insert': 'residentAdded',
  'allowed_emails.update': 'residentChanged',
  'allowed_emails.delete': 'residentRemoved',
  'allowed_emails.transfer_reservations': 'reservationsTransferred',
  'resources.insert': 'resourceAdded',
  'resources.update': 'resourceChanged',
  'resources.delete': 'resourceRemoved',
  'resources.set_opening_hours': 'openingHoursChanged',
  'settings.update': 'settingsChanged',
  'maintenance_windows.insert': 'maintenanceAdded',
  'maintenance_windows.delete': 'maintenanceRemoved',
  'resource_cleaning_windows.insert': 'cleaningAdded',
  'resource_cleaning_windows.delete': 'cleaningRemoved',
  'reservations.admin_cancel': 'reservationCancelled',
  'profiles.account_deleted': 'accountDeleted',
} as const;

export type AuditKind = (typeof KINDS)[keyof typeof KINDS] | 'other';

export function auditKind(entry: Pick<AuditEntry, 'entity' | 'action'>): AuditKind {
  const key = `${entry.entity}.${entry.action}`;
  return key in KINDS ? KINDS[key as keyof typeof KINDS] : 'other';
}

const asObject = (value: Json | null): Record<string, Json | undefined> =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : {};

const IGNORED = new Set(['updated_at', 'created_at']);

export type FieldChange = { field: string; before: string; after: string };

const show = (value: Json | undefined): string =>
  value === null || value === undefined || value === ''
    ? '–'
    : typeof value === 'object'
      ? JSON.stringify(value)
      : String(value);

/** Columns an update changed, with before → after values (FR-ADM-004 before/after). */
export function changedFields(entry: Pick<AuditEntry, 'before' | 'after'>): FieldChange[] {
  const before = asObject(entry.before);
  const after = asObject(entry.after);
  if (!entry.before || !entry.after) return [];
  return Object.keys(after)
    .filter((key) => !IGNORED.has(key) && JSON.stringify(before[key]) !== JSON.stringify(after[key]))
    .sort()
    .map((field) => ({ field, before: show(before[field]), after: show(after[field]) }));
}

/** The row the entry is about, for the detail column: e-mail, resource id, reason… */
export function auditSubject(entry: Pick<AuditEntry, 'entity' | 'entityId' | 'before' | 'after'>): {
  email?: string;
  resourceId?: string;
  reason?: string;
} {
  const row = { ...asObject(entry.before), ...asObject(entry.after) };
  const text = (value: Json | undefined) => (typeof value === 'string' && value !== '' ? value : undefined);
  switch (entry.entity) {
    case 'allowed_emails':
      return { email: entry.entityId ?? undefined };
    case 'resources':
      return { resourceId: entry.entityId ?? undefined };
    case 'maintenance_windows':
    case 'resource_cleaning_windows':
      return { resourceId: text(row.resource_id), reason: text(row.reason) };
    case 'reservations':
      return { reason: text(row.reason) };
    default:
      return {};
  }
}
