import { useMutation, useQueryClient } from '@tanstack/react-query';
import { authKeys, getSession, signOutDeleted } from '@/features/auth/api';
import type { Language } from '@/i18n';
import { requireSupabase } from '@/lib/supabase';
import type { Theme } from '@/lib/theme';

/** Columns a user may change on their own profile (column grant + RLS, FR-PROF-001). */
export type ProfilePatch = Partial<{
  full_name: string;
  phone: string | null;
  profile_public: boolean;
  locale: Language;
  theme: Theme;
}>;

export async function updateProfile(userId: string, patch: ProfilePatch): Promise<void> {
  const { error } = await requireSupabase().from('profiles').update(patch).eq('id', userId);
  if (error) throw error;
}

export function useUpdateProfileMutation(userId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: ProfilePatch) => updateProfile(userId, patch),
    onSettled: () => queryClient.invalidateQueries({ queryKey: authKeys.account() }),
  });
}

const PROFILE_COLUMNS =
  'email, full_name, phone, profile_public, locale, theme, notify_push, notify_email_confirmation, reminder_minutes, created_at, updated_at';
const RESERVATION_COLUMNS =
  'id, resource_id, period, party_size, exclusive, status, checked_in_at, ended_at, cancelled_at, cancel_reason, created_at';
const WAITLIST_COLUMNS =
  'id, resource_id, period, party_size, exclusive, status, queue_no, offered_at, offer_expires_at, responded_at, created_at';
// Browser push keys are device secrets, not personal data about the user: left out.
const PUSH_COLUMNS = 'id, endpoint, user_agent, created_at, last_used_at';

/**
 * Everything stored about the signed-in user, as JSON (FR-PROF-004, GDPR access and portability).
 * Only own rows are readable (RLS); the user filter also keeps an admin's export to their own data.
 */
export async function exportMyData(now = new Date()) {
  const session = await getSession();
  if (!session) throw new Error('not signed in');
  const supabase = requireSupabase();
  const uid = session.user.id;
  const [account, profile, reservations, waitlist, push] = await Promise.all([
    supabase.rpc('get_my_account'),
    supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', uid).maybeSingle(),
    supabase.from('reservations').select(RESERVATION_COLUMNS).eq('user_id', uid).order('created_at'),
    supabase.from('waitlist_entries').select(WAITLIST_COLUMNS).eq('user_id', uid).order('created_at'),
    supabase.from('push_subscriptions').select(PUSH_COLUMNS).eq('user_id', uid),
  ]);
  for (const result of [account, profile, reservations, waitlist, push]) if (result.error) throw result.error;
  return {
    exportedAt: now.toISOString(),
    account: { apartmentCode: account.data?.[0]?.apartment_code ?? null, role: account.data?.[0]?.role ?? null },
    profile: profile.data,
    reservations: reservations.data ?? [],
    waitlistEntries: waitlist.data ?? [],
    pushSubscriptions: push.data ?? [],
  };
}

/**
 * Delete the account (FR-PROF-004): running and future reservations are cancelled, past ones
 * anonymised, personal rows deleted. Then the local session ends.
 */
export async function deleteMyAccount(): Promise<void> {
  const { error } = await requireSupabase().rpc('delete_my_account');
  if (error) throw error;
  await signOutDeleted();
}
