import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { parseTstzRange } from '@/lib/datetime';
import { requireSupabase } from '@/lib/supabase';
import type { ImportRow, Resident, UnlistedAccount } from './model';
import type { ResidentOutput } from './schemas';

export const residentKeys = {
  all: ['residents'] as const,
  list: () => [...residentKeys.all, 'list'] as const,
  unlisted: () => [...residentKeys.all, 'unlisted'] as const,
  openReservations: (userId: string) => [...residentKeys.all, 'open-reservations', userId] as const,
};

/** Thrown when an e-mail is already on the list (unique key, case-insensitive by the lower-case check). */
export class DuplicateEmailError extends Error {
  constructor() {
    super('duplicate_email');
  }
}

const isUniqueViolation = (error: { code?: string }) => error.code === '23505';

/** Whitelist with "has signed in" from profiles; admins only (RLS, FR-WL-001/003). */
export async function fetchResidents(): Promise<Resident[]> {
  const supabase = requireSupabase();
  const [entries, profiles] = await Promise.all([
    supabase.from('allowed_emails').select('email, apartment_code, label, note, role, active').order('email'),
    supabase.from('profiles').select('id, email, full_name'),
  ]);
  if (entries.error) throw entries.error;
  if (profiles.error) throw profiles.error;
  const byEmail = new Map(profiles.data.map((p) => [p.email, p]));
  return entries.data.map((e) => {
    const profile = byEmail.get(e.email);
    return {
      email: e.email,
      apartmentCode: e.apartment_code,
      label: e.label,
      note: e.note,
      role: e.role,
      active: e.active,
      userId: profile?.id ?? null,
      fullName: profile?.full_name ?? null,
    };
  });
}

export function useResidentsQuery() {
  return useQuery({ queryKey: residentKeys.list(), queryFn: fetchResidents });
}

/** Signed-up accounts without a whitelist entry, e.g. who joined while it was off (FR-WL-008). */
export async function fetchUnlistedAccounts(): Promise<UnlistedAccount[]> {
  const supabase = requireSupabase();
  const [entries, profiles] = await Promise.all([
    supabase.from('allowed_emails').select('email'),
    supabase.from('profiles').select('id, email, full_name').order('email'),
  ]);
  if (entries.error) throw entries.error;
  if (profiles.error) throw profiles.error;
  const listed = new Set(entries.data.map((e) => e.email));
  return profiles.data
    .filter((p) => !listed.has(p.email))
    .map((p) => ({ userId: p.id, email: p.email, fullName: p.full_name }));
}

export function useUnlistedAccountsQuery() {
  return useQuery({ queryKey: residentKeys.unlisted(), queryFn: fetchUnlistedAccounts });
}

const toRow = (values: ResidentOutput) => ({
  apartment_code: values.apartmentCode || null,
  label: values.label || null,
  note: values.note || null,
  role: values.role,
});

export async function createResident(values: ResidentOutput): Promise<void> {
  const { error } = await requireSupabase()
    .from('allowed_emails')
    .insert({ email: values.email, active: values.active, ...toRow(values) });
  if (error) throw isUniqueViolation(error) ? new DuplicateEmailError() : error;
}

/** Edit an entry. Deactivation goes through `deactivateResident`, so this never sets `active` to false. */
export async function updateResident(email: string, values: ResidentOutput, reactivate: boolean): Promise<void> {
  const { error } = await requireSupabase()
    .from('allowed_emails')
    .update({ ...toRow(values), ...(reactivate ? { active: true } : {}) })
    .eq('email', email);
  if (error) throw error;
}

/** Deactivate; with `transferTo`, running and future reservations move to that user first (FR-WL-006). */
export async function deactivateResident(email: string, transferTo: string | null): Promise<number> {
  const { data, error } = await requireSupabase().rpc('deactivate_resident', {
    p_email: email,
    ...(transferTo ? { p_transfer_to: transferTo } : {}),
  });
  if (error) throw error;
  return data;
}

/** Add the new rows of a CSV import in one insert: all or nothing (FR-WL-002). */
export async function importResidents(rows: readonly ImportRow[]): Promise<number> {
  const fresh = rows.filter((r) => r.status === 'new');
  if (fresh.length === 0) return 0;
  const { error } = await requireSupabase()
    .from('allowed_emails')
    .insert(fresh.map((r) => ({ email: r.email, apartment_code: r.apartmentCode, label: r.label, role: r.role })));
  if (error) throw isUniqueViolation(error) ? new DuplicateEmailError() : error;
  return fresh.length;
}

/** Running and future reservations of a user, counted before deactivation (FR-WL-006). */
export async function countOpenReservations(userId: string, now = new Date()): Promise<number> {
  const { data, error } = await requireSupabase()
    .from('reservations')
    .select('period')
    .eq('user_id', userId)
    .in('status', ['booked', 'checked_in']);
  if (error) throw error;
  return data.filter((r) => {
    const period = parseTstzRange(r.period as string);
    return period !== null && period.end > now;
  }).length;
}

export function useOpenReservationCount(userId: string | null) {
  return useQuery({
    queryKey: residentKeys.openReservations(userId ?? ''),
    queryFn: () => countOpenReservations(userId ?? ''),
    enabled: userId !== null,
  });
}

/** Invalidate the list (and anything showing reservations) after a change. */
export function useResidentMutation<TArgs, TResult>(fn: (args: TArgs) => Promise<TResult>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSettled: () => queryClient.invalidateQueries({ queryKey: residentKeys.all }),
  });
}
