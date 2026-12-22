import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { getSession } from '@/features/auth/api';
import { bookingKeys } from '@/features/booking/api';
import { reservationKeys } from '@/features/reservations/api';
import { parseTstzRange } from '@/lib/datetime';
import { requireSupabase } from '@/lib/supabase';
import type { WaitlistEntry } from './model';

export const waitlistKeys = {
  all: ['waitlist'] as const,
  mine: () => [...waitlistKeys.all, 'mine'] as const,
};

const row = z.object({
  id: z.string(),
  resource_id: z.string(),
  period: z.string(),
  party_size: z.number(),
  exclusive: z.boolean(),
  status: z.enum(['waiting', 'offered']),
  offer_expires_at: z.string().nullable(),
  queue_no: z.number(),
});

export function parseWaitlist(rows: unknown): WaitlistEntry[] {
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
              offerExpiresAt: r.offer_expires_at ? new Date(r.offer_expires_at) : null,
              queueNo: r.queue_no,
            },
          ]
        : [];
    });
}

/**
 * The user's open waitlist entries (FR-BOOK-008). RLS shows admins every entry, so the user filter
 * is required. Others' entries are never readable.
 */
export async function fetchMyWaitlist(): Promise<WaitlistEntry[]> {
  const session = await getSession();
  if (!session) return [];
  const { data, error } = await requireSupabase()
    .from('waitlist_entries')
    .select('id, resource_id, period, party_size, exclusive, status, offer_expires_at, queue_no')
    .eq('user_id', session.user.id)
    .in('status', ['waiting', 'offered']);
  if (error) throw error;
  return parseWaitlist(data);
}

/**
 * Offers are made by the database (cancellations, the per-minute job), so the list is refreshed
 * every 30 s while the app is visible; push notifications follow in FR-NOTIF-008.
 */
export function useMyWaitlistQuery() {
  return useQuery({ queryKey: waitlistKeys.mine(), queryFn: fetchMyWaitlist, refetchInterval: 30_000 });
}

function useInvalidateWaitlist() {
  const queryClient = useQueryClient();
  return () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: waitlistKeys.all }),
      queryClient.invalidateQueries({ queryKey: reservationKeys.all }),
      queryClient.invalidateQueries({ queryKey: [...bookingKeys.all, 'occupancy'] }),
    ]);
}

export type JoinWaitlist = { resourceId: string; start: Date; end: Date; partySize: number; exclusive: boolean };

/** Join the FIFO queue for a taken period (BR-018); an offer may follow at once if it is free. */
export async function joinWaitlist(input: JoinWaitlist): Promise<WaitlistEntry['status']> {
  const { data, error } = await requireSupabase().rpc('join_waitlist', {
    p_resource_id: input.resourceId,
    p_starts_at: input.start.toISOString(),
    p_ends_at: input.end.toISOString(),
    p_party_size: input.partySize,
    p_exclusive: input.exclusive,
  });
  if (error) throw error;
  return data.status === 'offered' ? 'offered' : 'waiting';
}

export function useJoinWaitlistMutation() {
  const invalidate = useInvalidateWaitlist();
  return useMutation({ mutationFn: joinWaitlist, onSettled: invalidate });
}

export async function leaveWaitlist(entryId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('leave_waitlist', { p_entry_id: entryId });
  if (error) throw error;
}

export function useLeaveWaitlistMutation() {
  const invalidate = useInvalidateWaitlist();
  return useMutation({ mutationFn: leaveWaitlist, onSettled: invalidate });
}

export type AcceptResult = { reservationId: string } | { declinedCode: string };

/**
 * Accept an offer: the reservation is created with every rule applied. When a rule fails the
 * entry is declined with that rule's code and the offer passes on (BR-018).
 */
export async function acceptOffer(entryId: string): Promise<AcceptResult> {
  const { data, error } = await requireSupabase().rpc('accept_waitlist_offer', { p_entry_id: entryId });
  if (error) throw error;
  if (data.status === 'accepted' && data.reservation_id) return { reservationId: data.reservation_id };
  return { declinedCode: data.decline_reason ?? 'generic' };
}

export function useAcceptOfferMutation() {
  const invalidate = useInvalidateWaitlist();
  return useMutation({ mutationFn: acceptOffer, onSettled: invalidate });
}

export async function declineOffer(entryId: string): Promise<void> {
  const { error } = await requireSupabase().rpc('decline_waitlist_offer', { p_entry_id: entryId });
  if (error) throw error;
}

export function useDeclineOfferMutation() {
  const invalidate = useInvalidateWaitlist();
  return useMutation({ mutationFn: declineOffer, onSettled: invalidate });
}
