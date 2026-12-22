import { describe, expect, it } from 'vitest';
import {
  adminState,
  auditKind,
  auditSubject,
  canCancel,
  changedFields,
  dayRange,
  filterReservations,
  resourceNow,
  type AdminReservation,
} from './model';

const now = new Date('2026-12-22T10:00:00Z');
const at = (minutes: number) => new Date(now.getTime() + minutes * 60_000);

function reservation(overrides: Partial<AdminReservation> = {}): AdminReservation {
  return {
    id: 'r1',
    resourceId: 'gym',
    start: at(-30),
    end: at(30),
    status: 'booked',
    checkedInAt: null,
    partySize: 1,
    exclusive: false,
    cancelReason: null,
    ownerName: 'Éva Szabó',
    ownerEmail: 'eva@example.com',
    ...overrides,
  };
}

describe('admin model', () => {
  it('[FR-ADM-002] derives the state an admin sees', () => {
    expect(adminState(reservation({ start: at(60), end: at(120) }), now)).toBe('upcoming');
    expect(adminState(reservation(), now)).toBe('running');
    expect(adminState(reservation({ status: 'checked_in' }), now)).toBe('checkedIn');
    expect(adminState(reservation({ start: at(-90), end: at(-30) }), now)).toBe('completed');
    expect(adminState(reservation({ status: 'completed' }), now)).toBe('completed');
    expect(adminState(reservation({ status: 'cancelled', start: at(60), end: at(120) }), now)).toBe('cancelled');
    expect(canCancel('upcoming') && canCancel('running') && canCancel('checkedIn')).toBe(true);
    expect(canCancel('completed') || canCancel('cancelled')).toBe(false);
  });

  it('[FR-ADM-002] day filters cover whole local days in Budapest time', () => {
    expect(dayRange('today', now)).toEqual({
      start: new Date('2026-12-21T23:00:00Z'),
      end: new Date('2026-12-22T23:00:00Z'),
    });
    expect(dayRange('tomorrow', now).start).toEqual(new Date('2026-12-22T23:00:00Z'));
    expect(dayRange('week', now).end).toEqual(new Date('2026-12-28T23:00:00Z'));
    expect(dayRange('past', now)).toEqual({
      start: new Date('2026-12-14T23:00:00Z'),
      end: new Date('2026-12-22T23:00:00Z'),
    });
  });

  it('[FR-ADM-002] searches by name, e-mail or apartment and filters by resource and state', () => {
    const eva = reservation();
    const gabor = reservation({
      id: 'r2',
      resourceId: 'sauna',
      ownerName: 'Gábor Kiss',
      ownerEmail: 'gabor@example.com',
      start: at(60),
      end: at(120),
    });
    const apartmentOf = (email: string | null) => (email === 'gabor@example.com' ? 'B-204' : null);
    const run = (filter: Partial<Parameters<typeof filterReservations>[1]>) =>
      filterReservations([eva, gabor], { query: '', resourceId: 'all', state: 'all', ...filter }, now, apartmentOf).map(
        (r) => r.id,
      );

    expect(run({})).toEqual(['r1', 'r2']);
    expect(run({ query: 'b-204' })).toEqual(['r2']);
    expect(run({ query: 'SZABÓ' })).toEqual(['r1']);
    expect(run({ query: 'eva@' })).toEqual(['r1']);
    expect(run({ resourceId: 'sauna' })).toEqual(['r2']);
    expect(run({ state: 'running' })).toEqual(['r1']);
  });

  it('[FR-ADM-001] tells what happens on a resource right now', () => {
    const exclusive = { booking_mode: 'exclusive' as const, capacity: 1 };
    const shared = { booking_mode: 'shared' as const, capacity: 5 };
    const open = { booking_mode: 'shared' as const, capacity: null };
    const running = reservation({ partySize: 2 });
    const later = reservation({ id: 'r3', start: at(60), end: at(90) });

    expect(resourceNow(exclusive, [running], now)).toEqual({ kind: 'busy', until: at(30), owner: running });
    expect(resourceNow(shared, [running], now)).toEqual({ kind: 'places', free: 3, capacity: 5 });
    expect(resourceNow(open, [running], now)).toEqual({ kind: 'people', count: 2 });
    expect(resourceNow(shared, [later], now)).toEqual({ kind: 'free', until: at(60) });
    expect(resourceNow(shared, [reservation({ status: 'cancelled' })], now)).toEqual({ kind: 'free', until: null });
  });

  it('[FR-ADM-004] names audit entries and lists changed fields', () => {
    expect(auditKind({ entity: 'allowed_emails', action: 'insert' })).toBe('residentAdded');
    expect(auditKind({ entity: 'reservations', action: 'admin_cancel' })).toBe('reservationCancelled');
    expect(auditKind({ entity: 'something', action: 'else' })).toBe('other');

    expect(
      changedFields({
        before: { max_future_bookings: 3, note: null, updated_at: 'a' },
        after: { max_future_bookings: 5, note: 'x', updated_at: 'b' },
      }),
    ).toEqual([
      { field: 'max_future_bookings', before: '3', after: '5' },
      { field: 'note', before: '–', after: 'x' },
    ]);
    expect(changedFields({ before: null, after: { a: 1 } })).toEqual([]);

    expect(auditSubject({ entity: 'allowed_emails', entityId: 'eva@example.com', before: null, after: null })).toEqual({
      email: 'eva@example.com',
    });
    expect(
      auditSubject({
        entity: 'maintenance_windows',
        entityId: 'm1',
        before: null,
        after: { resource_id: 'sauna', reason: 'Heater repair' },
      }),
    ).toEqual({ resourceId: 'sauna', reason: 'Heater repair' });
  });
});
