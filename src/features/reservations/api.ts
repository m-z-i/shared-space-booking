import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { getSession } from '@/features/auth/api';
import { bookingKeys } from '@/features/booking/api';
import { parseTstzRange } from '@/lib/datetime';
import { requireSupabase } from '@/lib/supabase';
import { PAST_DAYS, type MyReservation } from './model';

export const reservationKeys = {
  all: ['reservations'] as const,
  mine: () => [...reservationKeys.all, 'mine'] as const,
};

const row = z.object({
  id: z.string(),
  resource_id: z.string(),
  period: z.string(),
  party_size: z.number(),
  exclusive: z.boolean(),
  status: z.enum(['booked', 'checked_in', 'completed', 'cancelled']),
  checked_in_at: z.string().nullable(),
  calendar_sequence: z.number().int().nonnegative().optional(),
});

export function parseReservations(rows: unknown): MyReservation[] {
  return z
    .array(row)
    .parse(rows)
    .flatMap((r) => {
      const range = parseTstzRange(r.period);
      return range
        ? [
            {
              id: r.id,
              resourceId: r.resource_id,
              start: range.start,
              end: range.end,
              partySize: r.party_size,
              exclusive: r.exclusive,
              status: r.status,
              checkedInAt: r.checked_in_at ? new Date(r.checked_in_at) : null,
              calendarSequence: r.calendar_sequence ?? 0,
            },
          ]
        : [];
    });
}

/**
 * The signed-in user's reservations ending after the start of the past 30 days (FR-BOOK-003).
 * RLS lets admins read every reservation, so the user filter is required, not only a narrowing.
 */
export async function fetchMyReservations(now = new Date()): Promise<MyReservation[]> {
  const session = await getSession();
  if (!session) return [];
  const from = new Date(now.getTime() - PAST_DAYS * 24 * 60 * 60 * 1000).toISOString();
  const { data, error } = await requireSupabase()
    .from('reservations')
    .select('id, resource_id, period, party_size, exclusive, status, checked_in_at, calendar_sequence')
    .eq('user_id', session.user.id)
    .overlaps('period', `[${from},)`)
    .limit(500);
  if (error) throw error;
  return parseReservations(data);
}

/** Own reservations, refetched on focus (FR-BOOK-003). Offline persistence comes with the PWA phase. */
export function useMyReservationsQuery() {
  return useQuery({ queryKey: reservationKeys.mine(), queryFn: () => fetchMyReservations() });
}

/** After any change the list, every day's occupancy and the reservation detail are stale. */
function useInvalidateAfterChange() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: reservationKeys.all }),
      queryClient.invalidateQueries({ queryKey: [...bookingKeys.all, 'occupancy'] }),
      queryClient.invalidateQueries({ queryKey: [...bookingKeys.all, 'reservation'] }),
    ]);
}

/** Cancel before or during the reservation (FR-BOOK-004, BR-008). */
export async function cancelReservation(reservationId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('cancel_reservation', { p_reservation_id: reservationId });
  if (error) throw error;
}

export function useCancelReservationMutation() {
  const invalidate = useInvalidateAfterChange();
  return useMutation({ mutationFn: cancelReservation, onSettled: invalidate });
}

/** End a running reservation now; the rest of the period is free (FR-CHK-004, BR-008). */
export async function endReservation(reservationId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('check_out', { p_reservation_id: reservationId });
  if (error) throw error;
}

export function useEndReservationMutation() {
  const invalidate = useInvalidateAfterChange();
  return useMutation({ mutationFn: endReservation, onSettled: invalidate });
}

export type ReservationChange = { reservationId: string; start: Date; end: Date };

/** Move or shorten a reservation that has not started; same id, resource, party and mode (FR-BOOK-005). */
export async function modifyReservation(change: ReservationChange): Promise<void> {
  const { error } = await requireSupabase().rpc('modify_reservation', {
    p_reservation_id: change.reservationId,
    p_starts_at: change.start.toISOString(),
    p_ends_at: change.end.toISOString(),
  });
  if (error) throw error;
}

export function useModifyReservationMutation() {
  const invalidate = useInvalidateAfterChange();
  return useMutation({ mutationFn: modifyReservation, onSettled: invalidate });
}

/** Optional check-in during the reservation; no location is used (FR-CHK-002, BR-010, ADR-0011). */
export async function checkIn(reservationId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('check_in', { p_reservation_id: reservationId });
  if (error) throw error;
}

export function useCheckInMutation() {
  const invalidate = useInvalidateAfterChange();
  return useMutation({ mutationFn: checkIn, onSettled: invalidate });
}

export type Extension = { reservationId: string; minutes: number };

/** Move the end later; same reservation, start, party and mode (FR-BOOK-010, BR-023). */
export async function extendReservation(extension: Extension): Promise<void> {
  const { error } = await requireSupabase().rpc('extend_reservation', {
    p_reservation_id: extension.reservationId,
    p_minutes: extension.minutes,
  });
  if (error) throw error;
}

export function useExtendReservationMutation() {
  const invalidate = useInvalidateAfterChange();
  return useMutation({ mutationFn: extendReservation, onSettled: invalidate });
}
