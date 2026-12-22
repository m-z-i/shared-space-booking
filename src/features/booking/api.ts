import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { addDays, parseTstzRange, timeOfDayMinutes, zonedDate } from '@/lib/datetime';
import { requireSupabase } from '@/lib/supabase';
import type { BookingSettings, OccupancyEntry, OpeningHours } from './model';

export const bookingKeys = {
  all: ['booking'] as const,
  openingHours: () => [...bookingKeys.all, 'opening-hours'] as const,
  settings: () => [...bookingKeys.all, 'settings'] as const,
  occupancy: (day: string) => [...bookingKeys.all, 'occupancy', day] as const,
  reservation: (id: string) => [...bookingKeys.all, 'reservation', id] as const,
};

export async function fetchOpeningHours(): Promise<OpeningHours[]> {
  const { data, error } = await requireSupabase()
    .from('resource_opening_hours')
    .select('resource_id, iso_weekday, opens_at, closes_at');
  if (error) throw error;
  return data.map((row) => ({
    resourceId: row.resource_id,
    isoWeekday: row.iso_weekday,
    opensMinutes: timeOfDayMinutes(row.opens_at),
    closesMinutes: timeOfDayMinutes(row.closes_at),
  }));
}

export function useOpeningHoursQuery() {
  return useQuery({ queryKey: bookingKeys.openingHours(), queryFn: fetchOpeningHours, staleTime: 5 * 60 * 1000 });
}

export async function fetchBookingSettings(): Promise<BookingSettings> {
  const { data, error } = await requireSupabase()
    .from('settings')
    .select('time_step_minutes, booking_grace_minutes, max_future_bookings')
    .single();
  if (error) throw error;
  return {
    stepMinutes: data.time_step_minutes,
    graceMinutes: data.booking_grace_minutes,
    maxFutureBookings: data.max_future_bookings,
  };
}

/** The complex timezone from settings (FR-ADM-003). */
export async function fetchComplexTimezone(): Promise<string> {
  const { data, error } = await requireSupabase().from('settings').select('timezone').single();
  if (error) throw error;
  return data.timezone;
}

export function useComplexTimezoneQuery() {
  return useQuery({
    queryKey: [...bookingKeys.settings(), 'timezone'],
    queryFn: fetchComplexTimezone,
    staleTime: 5 * 60 * 1000,
  });
}

export function useBookingSettingsQuery() {
  return useQuery({ queryKey: bookingKeys.settings(), queryFn: fetchBookingSettings, staleTime: 5 * 60 * 1000 });
}

const period = z.string().transform((value, ctx) => {
  const range = parseTstzRange(value);
  if (!range) {
    ctx.addIssue({ code: 'custom', message: 'invalid period' });
    return z.NEVER;
  }
  return range;
});

/** `get_occupancy()` rows; the generated types claim non-null columns, so parse at the boundary. */
const occupancyRow = z.object({
  kind: z.enum(['reservation', 'maintenance', 'cleaning']),
  resource_id: z.string(),
  period,
  reservation_id: z.string().nullable(),
  is_own: z.boolean().nullable(),
  exclusive: z.boolean().nullable(),
  party_size: z.number().nullable(),
  checked_in: z.boolean().nullable(),
  owner_apartment_code: z.string().nullable(),
  owner_full_name: z.string().nullable(),
  owner_phone: z.string().nullable(),
  owner_email: z.string().nullable(),
  reason: z.string().nullable(),
});

export function parseOccupancy(rows: unknown): OccupancyEntry[] {
  return z
    .array(occupancyRow)
    .parse(rows)
    .map((row) => ({
      kind: row.kind,
      resourceId: row.resource_id,
      start: row.period.start,
      end: row.period.end,
      reservationId: row.reservation_id,
      isOwn: row.is_own ?? false,
      exclusive: row.exclusive ?? false,
      partySize: row.party_size ?? 1,
      checkedIn: row.checked_in ?? false,
      owner: {
        apartmentCode: row.owner_apartment_code,
        fullName: row.owner_full_name,
        phone: row.owner_phone,
        email: row.owner_email,
      },
      reason: row.reason,
    }));
}

/** Reservations, maintenance and cleaning of every resource on a local day (FR-BOOK-001). */
export async function fetchOccupancy(day: string): Promise<OccupancyEntry[]> {
  const { data, error } = await requireSupabase().rpc('get_occupancy', {
    p_from: zonedDate(day, 0).toISOString(),
    p_to: zonedDate(addDays(day, 1), 0).toISOString(),
  });
  if (error) throw error;
  return parseOccupancy(data);
}

/**
 * Near real time (FR-BOOK-001: ≤ 5 s): refetched every 5 s while the page is visible and on focus.
 * Other residents' reservations are not readable through RLS, so Realtime cannot deliver them.
 */
export function useOccupancyQuery(day: string) {
  return useQuery({
    queryKey: bookingKeys.occupancy(day),
    queryFn: () => fetchOccupancy(day),
    staleTime: 5_000,
    refetchInterval: 5_000,
  });
}

export type NewReservation = {
  resourceId: string;
  start: Date;
  end: Date;
  partySize: number;
  exclusive: boolean;
};

/** Creates the reservation; every rule is checked by `create_reservation()` (FR-BOOK-002, ADR-0006). */
export async function createReservation(input: NewReservation): Promise<string> {
  const { data, error } = await requireSupabase().rpc('create_reservation', {
    p_resource_id: input.resourceId,
    p_starts_at: input.start.toISOString(),
    p_ends_at: input.end.toISOString(),
    p_party_size: input.partySize,
    p_exclusive: input.exclusive,
  });
  if (error) throw error;
  return data.id;
}

export function useCreateReservationMutation(day: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: createReservation,
    // Success or "just taken": the day's occupancy and own reservations may have changed.
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bookingKeys.occupancy(day) }),
        queryClient.invalidateQueries({ queryKey: ['reservations'] }),
      ]),
  });
}

export type QuickStart = { resourceId: string; minutes: number; partySize: number; exclusive: boolean };

/**
 * Start now for a duration (FR-BOOK-009). The database picks the start from its own clock, rounded
 * down to the time step (BR-022), and checks the whole period (BR-021).
 */
export async function quickStart(input: QuickStart): Promise<string> {
  const { data, error } = await requireSupabase().rpc('quick_start', {
    p_resource_id: input.resourceId,
    p_minutes: input.minutes,
    p_party_size: input.partySize,
    p_exclusive: input.exclusive,
  });
  if (error) throw error;
  return data.id;
}

export function useQuickStartMutation(day: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: quickStart,
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: bookingKeys.occupancy(day) }),
        queryClient.invalidateQueries({ queryKey: ['reservations'] }),
      ]),
  });
}

export type ReservationSummary = {
  id: string;
  resourceId: string;
  start: Date;
  end: Date;
  partySize: number;
  exclusive: boolean;
};

export async function fetchReservation(id: string): Promise<ReservationSummary | null> {
  const { data, error } = await requireSupabase()
    .from('reservations')
    .select('id, resource_id, period, party_size, exclusive')
    .eq('id', id)
    .maybeSingle();
  if (error) throw error;
  if (!data) return null;
  const range = parseTstzRange(String(data.period));
  if (!range) return null;
  return {
    id: data.id,
    resourceId: data.resource_id,
    start: range.start,
    end: range.end,
    partySize: data.party_size,
    exclusive: data.exclusive,
  };
}

export function useReservationQuery(id: string) {
  return useQuery({ queryKey: bookingKeys.reservation(id), queryFn: () => fetchReservation(id) });
}
