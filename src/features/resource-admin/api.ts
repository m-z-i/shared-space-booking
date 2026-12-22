import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { resourceKeys } from '@/features/resources/api';
import { parseTstzRange, toTstzRange } from '@/lib/datetime';
import { requireSupabase } from '@/lib/supabase';
import {
  hoursFromForm,
  rowFromForm,
  type AdminResource,
  type CleaningWindow,
  type HoursRow,
  type MaintenanceWindow,
  type ResourceFormValues,
  type UpcomingReservation,
} from './model';

export const resourceAdminKeys = {
  all: ['resource-admin'] as const,
  list: () => [...resourceAdminKeys.all, 'list'] as const,
  detail: (id: string) => [...resourceAdminKeys.all, 'detail', id] as const,
};

const COLUMNS =
  'id, key, category, booking_mode, capacity, name, description, min_minutes, max_minutes, advance_days, lead_minutes, season_start, season_end, sort_order, active';

export type AdminResourceListItem = AdminResource & { hours: HoursRow[] };

/** All resources incl. inactive ones (admins only by RLS), with opening hours (FR-RES-001). */
export async function fetchAdminResources(): Promise<AdminResourceListItem[]> {
  const supabase = requireSupabase();
  const [resources, hours] = await Promise.all([
    supabase.from('resources').select(COLUMNS).order('sort_order'),
    supabase.from('resource_opening_hours').select('resource_id, iso_weekday, opens_at, closes_at'),
  ]);
  if (resources.error) throw resources.error;
  if (hours.error) throw hours.error;
  return resources.data.map((r) => ({ ...r, hours: hours.data.filter((h) => h.resource_id === r.id) }));
}

export function useAdminResourcesQuery() {
  return useQuery({ queryKey: resourceAdminKeys.list(), queryFn: fetchAdminResources });
}

export type ResourceDetail = {
  resource: AdminResource;
  hours: HoursRow[];
  cleaning: CleaningWindow[];
  maintenance: MaintenanceWindow[];
  upcoming: UpcomingReservation[];
};

/** Resource with its windows and running/future reservations (owners visible to admins). */
export async function fetchResourceDetail(id: string, now = new Date()): Promise<ResourceDetail> {
  const supabase = requireSupabase();
  // Ends after now: the period is not strictly left of [now, ∞).
  const future = `[${now.toISOString()},)`;
  const [resource, hours, cleaning, maintenance, reservations] = await Promise.all([
    supabase.from('resources').select(COLUMNS).eq('id', id).single(),
    supabase.from('resource_opening_hours').select('iso_weekday, opens_at, closes_at').eq('resource_id', id),
    supabase
      .from('resource_cleaning_windows')
      .select('id, resource_id, iso_weekday, starts_at, ends_at')
      .eq('resource_id', id)
      .order('iso_weekday')
      .order('starts_at'),
    supabase
      .from('maintenance_windows')
      .select('id, resource_id, period, reason')
      .eq('resource_id', id)
      .not('period', 'sl', future),
    supabase
      .from('reservations')
      .select('id, period, profiles!reservations_user_id_fkey(full_name, email)')
      .eq('resource_id', id)
      .in('status', ['booked', 'checked_in'])
      .not('period', 'sl', future),
  ]);
  for (const result of [resource, hours, cleaning, maintenance, reservations]) if (result.error) throw result.error;

  const maintenanceWindows = (maintenance.data ?? []).flatMap((m) => {
    const period = parseTstzRange(m.period as string);
    return period && period.end > now ? [{ id: m.id, resource_id: m.resource_id, reason: m.reason, ...period }] : [];
  });
  const upcoming = (reservations.data ?? []).flatMap((r) => {
    const period = parseTstzRange(r.period as string);
    return period && period.end > now
      ? [{ id: r.id, ...period, ownerName: r.profiles?.full_name ?? null, ownerEmail: r.profiles?.email ?? null }]
      : [];
  });
  return {
    resource: resource.data as AdminResource,
    hours: hours.data ?? [],
    cleaning: cleaning.data ?? [],
    maintenance: maintenanceWindows.sort((a, b) => a.start.getTime() - b.start.getTime()),
    upcoming: upcoming.sort((a, b) => a.start.getTime() - b.start.getTime()),
  };
}

export function useResourceDetailQuery(id: string | null) {
  return useQuery({
    queryKey: resourceAdminKeys.detail(id ?? ''),
    queryFn: () => fetchResourceDetail(id ?? ''),
    enabled: id !== null,
  });
}

/** Create or update a resource and replace its opening hours. Returns the id (FR-RES-001, FR-RES-003). */
export async function saveResource(id: string | null, values: ResourceFormValues): Promise<string> {
  const supabase = requireSupabase();
  const row = rowFromForm(values);
  let resourceId = id;
  if (resourceId === null) {
    const { data, error } = await supabase
      .from('resources')
      .insert({ ...row, key: values.key.trim(), sort_order: 1000 })
      .select('id')
      .single();
    if (error) throw error;
    resourceId = data.id;
  } else {
    const { error } = await supabase.from('resources').update(row).eq('id', resourceId);
    if (error) throw error;
  }
  const { error } = await supabase.rpc('set_opening_hours', {
    p_resource_id: resourceId,
    p_hours: hoursFromForm(values),
  });
  if (error) throw error;
  return resourceId;
}

export async function reorderResources(ids: string[]): Promise<void> {
  const { error } = await requireSupabase().rpc('reorder_resources', { p_ids: ids });
  if (error) throw error;
}

/** Cancel reservations with notification to their owners (FR-RES-002, FR-RES-004, FR-RES-006). */
export async function cancelReservations(ids: string[], reason: string | null): Promise<number> {
  if (ids.length === 0) return 0;
  const { data, error } = await requireSupabase().rpc('admin_cancel_reservations', {
    p_ids: ids,
    ...(reason ? { p_reason: reason } : {}),
  });
  if (error) throw error;
  return data;
}

export async function addCleaningWindow(window: Omit<CleaningWindow, 'id'>): Promise<void> {
  const { error } = await requireSupabase().from('resource_cleaning_windows').insert(window);
  if (error) throw error;
}

export async function deleteCleaningWindow(id: string): Promise<void> {
  const { error } = await requireSupabase().from('resource_cleaning_windows').delete().eq('id', id);
  if (error) throw error;
}

export async function addMaintenanceWindow(window: Omit<MaintenanceWindow, 'id'>): Promise<void> {
  const { error } = await requireSupabase()
    .from('maintenance_windows')
    .insert({
      resource_id: window.resource_id,
      period: toTstzRange(window.start, window.end),
      reason: window.reason?.trim() ? window.reason.trim() : null,
    });
  if (error) throw error;
}

export async function deleteMaintenanceWindow(id: string): Promise<void> {
  const { error } = await requireSupabase().from('maintenance_windows').delete().eq('id', id);
  if (error) throw error;
}

/** Run an admin change and refresh admin and tenant views of resources. */
export function useResourceAdminMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: resourceAdminKeys.all }),
        queryClient.invalidateQueries({ queryKey: resourceKeys.all }),
      ]);
    },
  });
}
