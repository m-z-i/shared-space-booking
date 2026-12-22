import { useQuery } from '@tanstack/react-query';
import { requireSupabase } from '@/lib/supabase';
import type { Resource } from './model';

export const resourceKeys = {
  all: ['resources'] as const,
  list: () => [...resourceKeys.all, 'list'] as const,
};

const RESOURCE_COLUMNS =
  'id, key, category, booking_mode, capacity, name, description, min_minutes, max_minutes, advance_days, lead_minutes, season_start, season_end, sort_order';

export async function fetchResources(): Promise<Resource[]> {
  const { data, error } = await requireSupabase()
    .from('resources')
    .select(RESOURCE_COLUMNS)
    // Admins may read inactive resources too (RLS); the booking UI shows active ones only (FR-RES-002).
    .eq('active', true)
    .order('sort_order', { ascending: true });
  if (error) throw error;
  return data;
}

/** Active resources visible to the current user (RLS: whitelisted users only). FR-BOOK-001 */
export function useResourcesQuery() {
  return useQuery({
    queryKey: resourceKeys.list(),
    queryFn: fetchResources,
    staleTime: 5 * 60 * 1000,
  });
}
