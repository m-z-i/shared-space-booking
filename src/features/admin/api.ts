import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { authKeys } from '@/features/auth/api';
import { bookingKeys } from '@/features/booking/api';
import { residentKeys } from '@/features/residents/api';
import { parseTstzRange, toTstzRange } from '@/lib/datetime';
import { requireSupabase } from '@/lib/supabase';
import type { AdminReservation, AuditEntry } from './model';

export const adminKeys = {
  all: ['admin'] as const,
  overview: () => [...adminKeys.all, 'overview'] as const,
  reservations: (start: string, end: string) => [...adminKeys.all, 'reservations', start, end] as const,
  maintenance: () => [...adminKeys.all, 'maintenance'] as const,
  settings: () => [...adminKeys.all, 'settings'] as const,
  purgePreview: () => [...adminKeys.all, 'purge-preview'] as const,
  audit: (limit: number) => [...adminKeys.all, 'audit', limit] as const,
};

const reservationStatus = z.enum(['booked', 'checked_in', 'completed', 'cancelled']);

/** All reservations overlapping [start, end) with owners; admins read every row (RLS, FR-ADM-002). */
export async function fetchReservationsBetween(start: Date, end: Date): Promise<AdminReservation[]> {
  const { data, error } = await requireSupabase()
    .from('reservations')
    .select(
      'id, resource_id, period, status, checked_in_at, party_size, exclusive, cancel_reason, profiles!reservations_user_id_fkey(full_name, email)',
    )
    .overlaps('period', toTstzRange(start, end))
    .order('period');
  if (error) throw error;
  return data.flatMap((r) => {
    const period = parseTstzRange(r.period as string);
    if (!period) return [];
    return [
      {
        id: r.id,
        resourceId: r.resource_id,
        ...period,
        status: reservationStatus.parse(r.status),
        checkedInAt: r.checked_in_at ? new Date(r.checked_in_at) : null,
        partySize: r.party_size,
        exclusive: r.exclusive,
        cancelReason: r.cancel_reason,
        ownerName: r.profiles?.full_name ?? null,
        ownerEmail: r.profiles?.email ?? null,
      },
    ];
  });
}

export function useAdminReservationsQuery(range: { start: Date; end: Date }) {
  return useQuery({
    queryKey: adminKeys.reservations(range.start.toISOString(), range.end.toISOString()),
    queryFn: () => fetchReservationsBetween(range.start, range.end),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
}

const overviewSchema = z.object({
  emailsSentToday: z.number(),
  emailDailyBudget: z.number(),
  lastBackup: z.object({ finishedAt: z.string(), success: z.boolean() }).nullable(),
});

export type AdminOverview = z.infer<typeof overviewSchema>;

export async function fetchOverview(): Promise<AdminOverview> {
  const { data, error } = await requireSupabase().rpc('admin_overview');
  if (error) throw error;
  return overviewSchema.parse(data);
}

export function useOverviewQuery() {
  return useQuery({ queryKey: adminKeys.overview(), queryFn: fetchOverview, refetchInterval: 5 * 60_000 });
}

export type UpcomingMaintenance = { id: string; resourceId: string; start: Date; end: Date; reason: string | null };

/** Maintenance that has not ended, within the next `days` days (FR-ADM-001). */
export async function fetchUpcomingMaintenance(now = new Date(), days = 14): Promise<UpcomingMaintenance[]> {
  const horizon = new Date(now.getTime() + days * 86_400_000);
  const { data, error } = await requireSupabase()
    .from('maintenance_windows')
    .select('id, resource_id, period, reason')
    .overlaps('period', toTstzRange(now, horizon));
  if (error) throw error;
  return data
    .flatMap((m) => {
      const period = parseTstzRange(m.period as string);
      return period ? [{ id: m.id, resourceId: m.resource_id, reason: m.reason, ...period }] : [];
    })
    .sort((a, b) => a.start.getTime() - b.start.getTime());
}

export function useUpcomingMaintenanceQuery() {
  return useQuery({ queryKey: adminKeys.maintenance(), queryFn: () => fetchUpcomingMaintenance() });
}

/** Cancel a resident's reservation; the reason goes to them (FR-ADM-002, FR-NOTIF-004). */
export async function cancelReservation({ id, reason }: { id: string; reason: string }): Promise<void> {
  const { error } = await requireSupabase().rpc('cancel_reservation', { p_reservation_id: id, p_reason: reason });
  if (error) throw error;
}

export function useCancelReservationMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: cancelReservation,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.all }),
        queryClient.invalidateQueries({ queryKey: bookingKeys.all }),
      ]);
    },
  });
}

const SETTINGS_COLUMNS =
  'timezone, max_future_bookings, max_per_resource_per_day, waitlist_offer_minutes, email_password_enabled, whitelist_enabled, email_daily_budget';

export type AdminSettings = {
  timezone: string;
  max_future_bookings: number;
  max_per_resource_per_day: number;
  waitlist_offer_minutes: number;
  email_password_enabled: boolean;
  whitelist_enabled: boolean;
  email_daily_budget: number;
};

export async function fetchSettings(): Promise<AdminSettings> {
  const { data, error } = await requireSupabase().from('settings').select(SETTINGS_COLUMNS).single();
  if (error) throw error;
  return data;
}

export function useSettingsQuery() {
  return useQuery({ queryKey: adminKeys.settings(), queryFn: fetchSettings });
}

/** Global settings; admins only (RLS), every change audited (FR-ADM-003, FR-ADM-004). */
export async function updateSettings(patch: AdminSettings): Promise<void> {
  const { error } = await requireSupabase().from('settings').update(patch).eq('id', true);
  if (error) throw error;
}

export function useUpdateSettingsMutation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: updateSettings,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: adminKeys.all }),
        // Switching the whitelist on deletes accounts and cancels their reservations (FR-WL-007).
        queryClient.invalidateQueries({ queryKey: bookingKeys.all }),
        queryClient.invalidateQueries({ queryKey: residentKeys.all }),
        queryClient.invalidateQueries({ queryKey: authKeys.emailPasswordEnabled() }),
        queryClient.invalidateQueries({ queryKey: authKeys.timezone() }),
      ]);
    },
  });
}

export type PurgePreview = { accounts: number; reservations: number };

/** What switching the whitelist on would delete; admins only (FR-WL-007). */
export async function fetchPurgePreview(): Promise<PurgePreview> {
  const { data, error } = await requireSupabase().rpc('whitelist_purge_preview');
  if (error) throw error;
  return data[0] ?? { accounts: 0, reservations: 0 };
}

/** Fetched fresh each time the confirmation opens, so the numbers are current. */
export function usePurgePreviewQuery(enabled: boolean) {
  return useQuery({ queryKey: adminKeys.purgePreview(), queryFn: fetchPurgePreview, enabled, staleTime: 0, gcTime: 0 });
}

/** Newest audit entries first (FR-ADM-004; retained 12 months by apply_retention). */
export async function fetchAuditLog(limit: number): Promise<AuditEntry[]> {
  const { data, error } = await requireSupabase()
    .from('audit_log')
    .select('id, created_at, actor_id, action, entity, entity_id, before, after')
    .order('created_at', { ascending: false })
    .order('id', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data.map((e) => ({
    id: e.id,
    createdAt: new Date(e.created_at),
    actorId: e.actor_id,
    action: e.action,
    entity: e.entity,
    entityId: e.entity_id,
    before: e.before,
    after: e.after,
  }));
}

export function useAuditLogQuery(limit: number) {
  return useQuery({
    queryKey: adminKeys.audit(limit),
    queryFn: () => fetchAuditLog(limit),
    placeholderData: keepPreviousData,
  });
}
